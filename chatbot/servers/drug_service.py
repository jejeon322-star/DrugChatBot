"""의약품 제품 식별 및 제품별 문서 색인. 원본 JSON은 수정하지 않습니다."""
import hashlib
import html
import json
import re
from collections import Counter

import chromadb
import tiktoken


class DrugService:
    def __init__(self, base_dir, embedding_model, embed, embedding_endpoint=""):
        self.base_dir = base_dir
        self.data_dir = base_dir / "drugdata"
        self.embedding_model = embedding_model
        self.embedding_endpoint = embedding_endpoint
        self.embed = embed
        self.products = {}
        self.collection = None
        self.counts = Counter()
        self.ready = False
        self.report = {}

    def load_records(self):
        """외부 API 호출 없이 JSON 관계와 문서를 검사합니다."""
        products_path = self.data_dir / "drugs.json"
        documents_dir = self.data_dir / "documents"
        if not products_path.is_file() or not documents_dir.is_dir():
            raise RuntimeError(f"{self.data_dir}에 drugs.json과 documents 폴더가 필요합니다.")
        products = json.loads(products_path.read_text(encoding="utf-8-sig"))
        self.products = {}
        for product in products:
            drug_id = product["drug_id"]
            if drug_id in self.products:
                raise ValueError(f"중복 제품 ID: {drug_id}")
            self.products[drug_id] = product

        records, excluded, seen = [], [], set()
        tokenizer = tiktoken.get_encoding("cl100k_base")
        paths = sorted(documents_dir.glob("*.json"))
        for path in paths:
            doc = json.loads(path.read_text(encoding="utf-8-sig"))
            drug_id = doc.get("drug_id")
            product = self.products.get(drug_id)
            reason = None
            if product is None or doc.get("doc_id") not in product.get("document_ids", []):
                reason = "제품 목록에 연결되지 않은 문서"
            text = (doc.get("text") or "").strip()
            has_table = "<table" in html.unescape(doc.get("raw_xml") or "").lower() or any(
                str(paragraph.get("kind", "")).lower() == "table"
                or "<table" in html.unescape(str(paragraph.get("raw_content", ""))).lower()
                for section in doc.get("sections", [])
                for paragraph in section.get("paragraphs", [])
            )
            if not reason:
                if not text:
                    reason = "빈 본문"
                elif has_table:
                    reason = "표 구조 검토 필요"
                elif len(text) > 10000:
                    reason = "긴 문서의 문맥 보존 청킹 필요"
            if reason:
                excluded.append({"file": path.name, "reason": reason})
                continue
            doc_id = doc["doc_id"]
            if doc_id in seen:
                raise ValueError(f"중복 문서 ID: {doc_id}")
            seen.add(doc_id)
            title = doc.get("title") or doc_id
            document_text = (
                f"제품명: {product['product_name']}\n"
                f"업체명: {product.get('company_name') or ''}\n"
                f"항목: {title}\n\n{text}"
            )
            if len(tokenizer.encode(document_text, disallowed_special=())) > 8000:
                excluded.append({"file": path.name, "reason": "임베딩 토큰 한도 검토 필요"})
                continue
            records.append({
                "id": doc_id,
                "text": document_text,
                "metadata": {
                    "drug_id": drug_id, "doc_id": doc_id, "source": title,
                    "source_url": doc.get("source_url") or "",
                    "source_name": doc.get("source_name") or "",
                    "section_type": doc.get("section_type") or "",
                    "collected_at": doc.get("collected_at") or "",
                    "source_updated_at": doc.get("source_updated_at") or "",
                },
            })
        if not records:
            raise RuntimeError("검색 가능한 의약품 문서가 없습니다.")
        expected = {doc_id for p in products for doc_id in p.get("document_ids", [])}
        found = {json.loads(p.read_text(encoding="utf-8-sig"))["doc_id"] for p in paths}
        missing = sorted(expected - found)
        if missing:
            raise RuntimeError(f"제품 목록에 연결된 문서 {len(missing)}개가 누락되었습니다: {missing[:3]}")
        self.counts = Counter(r["metadata"]["drug_id"] for r in records)
        self.report = {
            "products": len(products), "documents": len(paths),
            "indexed_documents": len(records), "held_documents": len(excluded),
            "held_reasons": dict(Counter(item["reason"] for item in excluded)),
            "held_files": excluded,
        }
        self.records = records
        return records

    def prepare(self):
        self.ready = False
        records = self.load_records()
        fingerprint = hashlib.sha256(json.dumps({
            "version": "drug-demo-v1", "model": self.embedding_model,
            "endpoint": self.embedding_endpoint, "records": records,
        }, ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()[:20]
        client = chromadb.PersistentClient(path=str(self.base_dir / "chroma_data"))
        self.collection = client.get_or_create_collection(
            name=f"drug_docs_{fingerprint}",
            metadata={"hnsw:space": "cosine"}, embedding_function=None,
        )
        existing_ids = set(self.collection.get(include=[])["ids"])
        pending = [r for r in records if r["id"] not in existing_ids]
        print(f"[의약품] 제품 {len(self.products)}개 / 검색 문서 {len(records)}개 / 보류 {self.report['held_documents']}개", flush=True)
        print(f"[의약품] 새로 임베딩할 문서: {len(pending)}개", flush=True)
        for start in range(0, len(pending), 5):
            batch = pending[start:start + 5]
            texts = [r["text"] for r in batch]
            vectors = self.embed(texts)
            if len(vectors) != len(batch):
                raise RuntimeError("임베딩 응답 개수가 입력 문서 수와 다릅니다.")
            self.collection.upsert(
                ids=[r["id"] for r in batch], documents=texts, embeddings=vectors,
                metadatas=[r["metadata"] for r in batch],
            )
            print(f"[의약품] 저장 완료 {min(start + 5, len(pending))}/{len(pending)}", flush=True)
        self.ready = True
        print("[의약품] 검색 준비 완료", flush=True)

    def list_products(self):
        return [{
            "drug_id": p["drug_id"], "product_name": p["product_name"],
            "company_name": p.get("company_name") or "",
            "document_count": self.counts[p["drug_id"]],
        } for p in sorted(self.products.values(), key=lambda p: p["product_name"])]

    def search(self, drug_id, question):
        count = self.counts[drug_id]
        if not count:
            return []
        query = f"제품명: {self.products[drug_id]['product_name']}\n질문: {question}"
        result = self.collection.query(
            query_embeddings=self.embed([query]), where={"drug_id": drug_id},
            n_results=min(5, count), include=["documents", "metadatas", "distances"],
        )
        return [{"text": text, **meta, "score": round(1 - distance, 4)}
                for text, meta, distance in zip(result["documents"][0], result["metadatas"][0], result["distances"][0])]

    def match_products(self, names):
        def normalize(value):
            return re.sub(r"[^가-힣a-z0-9]", "", value.lower())
        groups = []
        for name in names:
            needle = normalize(name)
            if len(needle) < 2:
                groups.append([])
                continue
            matches = []
            for drug_id, product in self.products.items():
                product_name = normalize(product["product_name"])
                ingredients = normalize(product.get("ingredient_names") or product.get("main_ingredient_raw") or "")
                if needle in product_name or needle in ingredients:
                    matches.append(drug_id)
            groups.append(matches)
        return groups

    def search_natural(self, question, drug_ids=None, topic="overview", search_terms=None):
        # 증상 탐색은 부작용에 증상이 언급된 문서가 아닌 효능·효과에서 시작합니다.
        if not drug_ids and search_terms:
            # 짧은 증상어가 긴 문서의 벡터 검색에서 묻히지 않도록 원문 일치 검색을 우선합니다.
            matched = []
            for record in self.records:
                if record["metadata"]["section_type"] != "EE":
                    continue
                body = record["text"].split("\n\n", 1)[-1]
                hits = sum(term in body for term in search_terms)
                if hits:
                    matched.append({"text": record["text"], **record["metadata"], "score": None, "hits": hits})
            if matched:
                matched.sort(key=lambda item: (-item["hits"], item["drug_id"]))
                return matched[:6]
        where = {"drug_id": {"$in": drug_ids}} if drug_ids else {"section_type": "EE"}
        available = self.collection.get(where=where, include=[])["ids"]
        if not available:
            return []
        result = self.collection.query(
            query_embeddings=self.embed([question]), where=where,
            n_results=min(20, len(available)),
            include=["documents", "metadatas", "distances"],
        )
        candidates = [{"text": text, **meta, "score": round(1-distance, 4)}
                      for text, meta, distance in zip(result["documents"][0], result["metadatas"][0], result["distances"][0])]
        if drug_ids and topic == "overview":
            candidates.sort(key=lambda c: (c["section_type"] != "EE", -c["score"]))
        # 한 제품의 문서가 전체 결과를 차지하지 않도록 제한합니다.
        picked, counts = [], Counter()
        for candidate in candidates:
            if counts[candidate["drug_id"]] >= 2:
                continue
            picked.append(candidate)
            counts[candidate["drug_id"]] += 1
            if len(picked) == 6:
                break
        return picked
