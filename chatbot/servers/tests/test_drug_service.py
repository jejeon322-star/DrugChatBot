"""실제 GMS 호출 없이 제품 격리, 색인 재사용, API 오류 경계를 검증합니다."""
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fastapi.testclient import TestClient
from drug_service import DrugService
import main


class DrugTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        data = self.root / 'drugdata'
        (data / 'documents').mkdir(parents=True)
        self.products = [
            {'drug_id': 'mfds:1', 'product_name': '제품A', 'company_name': '업체A', 'document_ids': ['doc-a']},
            {'drug_id': 'mfds:2', 'product_name': '제품B', 'company_name': '업체B', 'document_ids': ['doc-b']},
            {'drug_id': 'mfds:3', 'product_name': '보류제품', 'document_ids': ['doc-c']},
        ]
        (data / 'drugs.json').write_text(json.dumps(self.products), encoding='utf-8')
        for drug_id, doc_id in [('mfds:1', 'doc-a'), ('mfds:2', 'doc-b'), ('mfds:3', 'doc-c')]:
            doc = {'drug_id': drug_id, 'doc_id': doc_id, 'text': '해당 제품의 시험용 근거',
                   'title': doc_id, 'sections': [], 'source_url': 'https://example.org/' + doc_id}
            if doc_id == 'doc-c':
                doc['raw_xml'] = '&lt;TABLE&gt;검토 필요&lt;/TABLE&gt;'
            (data / 'documents' / (doc_id + '.json')).write_text(json.dumps(doc), encoding='utf-8')
        self.embedded = []
        def embed(texts):
            self.embedded.extend(texts)
            return [[1.0, 0.25, 0.5] for _ in texts]
        self.embed = embed
        self.service = DrugService(self.root, 'test-model', embed)
        self.service.prepare()

    def tearDown(self):
        # Windows Chroma handles may remain open until process exit.
        try:
            self.temp.cleanup()
        except PermissionError:
            pass

    def test_filter_never_returns_another_product(self):
        results = self.service.search('mfds:1', '제품B도 알려줘')
        self.assertEqual({r['drug_id'] for r in results}, {'mfds:1'})
        self.assertEqual(self.service.search('mfds:3', '설명'), [])
        self.assertEqual(self.service.report['held_documents'], 1)

    def test_restart_reuses_vectors_and_new_dataset_excludes_old_doc(self):
        before = len(self.embedded)
        restarted = DrugService(self.root, 'test-model', self.embed)
        restarted.prepare()
        self.assertEqual(len(self.embedded), before)
        doc = self.root / 'drugdata/documents/doc-a.json'
        content = json.loads(doc.read_text())
        content['text'] = '변경된 근거'
        doc.write_text(json.dumps(content), encoding='utf-8')
        changed = DrugService(self.root, 'test-model', self.embed)
        changed.prepare()
        self.assertNotEqual(changed.collection.name, restarted.collection.name)
        self.assertIn('변경된 근거', changed.search('mfds:1', '질문')[0]['text'])

    def test_symptom_search_prefers_indication_not_adverse_effect(self):
        self.service.records = [
            {"text": "제품명: A\n\n변비증", "metadata": {"drug_id": "mfds:1", "section_type": "EE"}},
            {"text": "제품명: B\n\n변비 부작용", "metadata": {"drug_id": "mfds:2", "section_type": "NB"}},
        ]
        results = self.service.search_natural('변비에 쓰는 약', topic='symptom', search_terms=['변비'])
        self.assertEqual([r['drug_id'] for r in results], ['mfds:1'])

    def test_social_reply_skips_search_and_keeps_mixed_questions(self):
        with patch.object(main, 'ask_gpt') as ask:
            client = TestClient(main.app)
            for message in ('고마워!', '감사합니다 😊', '안녕', '웅'):
                response = client.post('/drug-chat', json={'message': message})
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()['response_kind'], 'social')
                self.assertEqual(response.json()['references'], [])
            ask.assert_not_called()
            self.assertIsNone(main.quick_social_kind('고마워, 마그밀은 무슨 약이야?'))
            client.close()

    def test_natural_question_without_product_selection(self):
        with patch.object(main, 'drug_service', self.service), patch.object(main, 'ask_gpt', side_effect=[
            '{"drug_names":["제품A"],"topic":"overview"}', '제품A 설명 [E1]',
            '{"drug_names":["없는약"],"topic":"overview"}',
        ]) as ask:
            client = TestClient(main.app)
            response = client.post('/drug-chat', json={'message': '제품A는 무슨 약이야?'})
            self.assertEqual(response.status_code, 200)
            self.assertEqual({r['drug_id'] for r in response.json()['references']}, {'mfds:1'})
            missing = client.post('/drug-chat', json={'message': '없는약은 뭐야?'})
            self.assertFalse(missing.json()['rag_used'])
            self.assertEqual(ask.call_count, 3)
            client.close()

    def test_api_validation_references_and_disabled_old_routes(self):
        with patch.object(main, 'drug_service', self.service), patch.object(main, 'ask_gpt', return_value='시험 답변 [E1]') as ask:
            client = TestClient(main.app)
            self.assertEqual(len(client.get('/drugs').json()['products']), 3)
            response = client.post('/drug-chat', json={'drug_id': 'mfds:1', 'message': '설명'})
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()['references'][0]['drug_id'], 'mfds:1')
            self.assertNotIn('제품명: 제품B', ask.call_args.args[1])
            self.assertEqual(client.post('/drug-chat', json={'drug_id': 'missing', 'message': '설명'}).status_code, 404)
            self.assertEqual(client.post('/drug-chat', json={'drug_id': 'mfds:1', 'message': '   '}).status_code, 422)
            self.assertEqual(client.post('/drug-chat', json={'drug_id': 'mfds:1', 'message': 'x' * 2001}).status_code, 422)
            ask.reset_mock()
            held = client.post('/drug-chat', json={'drug_id': 'mfds:3', 'message': '설명'})
            self.assertFalse(held.json()['rag_used'])
            ask.assert_not_called()
            for route in ('/chat', '/search', '/integrated-chat', '/upload'):
                self.assertEqual(client.post(route).status_code, 410)
            self.service.ready = False
            self.assertEqual(client.get('/drugs').status_code, 503)
            client.close()


if __name__ == '__main__':
    unittest.main()
