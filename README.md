# RAG 기반 의약품 정보 챗봇

약 이름이나 증상을 자연어로 입력하면 관련 의약품 문서를 검색하고, 생성형 AI가 근거를 바탕으로 설명하는 웹 챗봇입니다. FastAPI 서버, HTML/CSS/JavaScript 화면, GMS API, ChromaDB를 사용합니다.

> 의약품 정보 조회와 학습을 위한 프로젝트입니다. 환자별 투약 결정, 처방 변경 또는 병용 안전 판정을 대신하지 않습니다. 수집 자료가 최신 허가사항과 일치하는지는 별도로 확인해야 합니다.

## 1 주요 기능

- **자연어 질문:** 의약품 선택창 없이 약 이름 또는 증상으로 질문합니다.
- **약 이름 검색:** 질문에서 약명·성분명을 추출하고 등록된 제품 후보의 문서를 검색합니다.
- **증상 검색:** 효능·효과 문서에서 핵심 단어 일치를 먼저 찾고, 일치 자료가 없으면 벡터 검색으로 보완합니다.
- **근거 기반 답변:** 검색 문서를 GMS에 전달하여 설명을 만들고 근거 번호와 원문 링크를 표시합니다.
- **자료 부족 안내:** 등록되지 않은 약이나 확인되지 않은 정보는 자료 범위를 알리도록 구성했습니다.
- **일상 대화:** “고마워”, “안녕”, “알겠어” 등은 별도의 응답으로 처리합니다. 단순 인사는 GMS를 호출하지 않습니다.
- **색인 재사용:** 자료·모델·API 주소가 같으면 저장된 벡터를 재사용합니다. 저장 도중 실패하면 다음 실행에서 남은 문서부터 처리합니다.

질문 예시:

```text
마그밀은 무슨 약이야?
변비에 쓰이는 약은 뭐가 있어?
마그밀은 어떻게 보관해?
고마워!
```

## 2 실행 환경

- Windows와 PowerShell 기준 안내
- Python 3.12 기준으로 개발 및 실행 확인
- GMS API 키와 사용 가능한 채팅·임베딩 모델
- 최초 패키지 설치, 최초 토크나이저 사전 다운로드, GMS 호출 시 인터넷 연결 필요
- Node.js는 JavaScript 문법 검사에만 필요하며 앱 실행에는 필요하지 않습니다.

## 3 최초 설치

VS Code에서 `Live` 폴더 전체를 연 뒤 **터미널 → 새 터미널**을 선택합니다. 아래 절대 경로는 현재 개발 PC 기준이며 다른 PC에서는 프로젝트를 저장한 경로로 바꿉니다.

```powershell
cd "C:\SSAFY\workspace-git\live-db\ChatBot_PJT\Live\servers"
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

이미 정상적인 `.venv`가 있다면 다시 만들 필요 없이 의존성 설치부터 진행합니다. 실행과 설치 모두 `.venv` 안의 Python을 지정하면 다른 환경에 패키지가 설치되는 문제를 피할 수 있습니다.

### GMS 설정

`servers/.env`를 편집합니다. 파일이 없을 때만 `.env.example`을 복사합니다.

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

```dotenv
GMS_KEY=본인의_실제_GMS_API_키
GMS_BASE_URL=https://gms.ssafy.io/gmsapi/api.openai.com/v1
GPT_MODEL=gpt-5.4-mini
EMBEDDING_MODEL=text-embedding-3-large
```

모델명은 이 프로젝트에서 실행을 확인한 설정 예시입니다. 본인 계정의 지원 모델과 이용 한도를 확인합니다. `.env`는 Git 제외 대상이며 실제 키를 README, 화면 캡처, 제출물에 포함하지 않습니다.

### 데이터 배치

다음 경로가 존재해야 합니다. `drugdata/prepared/drugs.json`처럼 중간 폴더를 추가하지 않습니다.

```text
servers/drugdata/drugs.json
servers/drugdata/documents/*.json
```

`drugs.json`의 제품별 `document_ids`와 상세 문서의 `doc_id`, `drug_id`가 연결되어 있어야 합니다. 일반 JSON 파일을 이름만 바꿔 넣는 방식은 지원하지 않습니다.

## 4 프로젝트 실행

### 터미널 1에서 API 서버 실행

```powershell
cd "C:\SSAFY\workspace-git\live-db\ChatBot_PJT\Live\servers"
.\.venv\Scripts\python.exe -X utf8 main.py
```

`[의약품] 검색 준비 완료`와 서버 시작 메시지를 기다립니다. 처음에는 문서 임베딩 생성에 시간과 GMS 사용량이 소요됩니다. 자료와 설정이 같으면 다음 실행에서 `새로 임베딩할 문서: 0개`가 출력됩니다.

### 터미널 2에서 화면 서버 실행

첫 번째 터미널을 유지하고 새 터미널을 엽니다.

```powershell
cd "C:\SSAFY\workspace-git\live-db\ChatBot_PJT\Live\front"
..\servers\.venv\Scripts\python.exe -m http.server 5500 --bind 127.0.0.1
```

- 채팅 화면: [http://127.0.0.1:5500/index.html](http://127.0.0.1:5500/index.html)
- API 시험 화면: [http://localhost:8000/docs](http://localhost:8000/docs)

화면에서 질문을 입력하고 **전송** 또는 **Enter**를 누릅니다. 답변 생성 중에는 중복 전송을 막고, 오류가 발생하면 말풍선으로 안내합니다.

설치를 마쳤다면 `Live/start_server.bat`와 `Live/start_front.bat`를 차례로 더블 클릭해도 됩니다. 종료는 각 터미널에서 `Ctrl+C`입니다. 서버 코드 변경 후에는 수동으로 재시작하고, 화면 코드 변경 후에는 브라우저에서 `Ctrl+F5`를 누릅니다.

## 5 폴더 구조

```text
Live/
├─ README.md                       # 실행 방법과 프로젝트 설명
├─ README_DRUG.md                  # 기존 작업 기록과 실행 메모
├─ start_server.bat                # API 서버 실행
├─ start_front.bat                 # 화면 서버 실행
├─ output/pdf/
│  └─ 의약품_챗봇_고찰보고서.pdf     # 제출용 고찰 보고서
├─ front/
│  ├─ index.html                   # 채팅 화면
│  ├─ style.css                    # 화면 스타일과 배경 설정
│  ├─ script_v4.js                 # 현재 사용 중인 자연어 채팅 로직
│  ├─ script.js, script_v1~v3.js    # 이전 단계 학습용 코드
│  └─ image/                       # 배경 이미지
├─ servers/
│  ├─ main.py                      # GMS 호출, 질문 해석, API 라우팅
│  ├─ drug_service.py              # JSON 검사, 임베딩 저장, 문서 검색
│  ├─ requirements.txt             # Python 의존성
│  ├─ .env.example                 # 환경설정 예시
│  ├─ .env                         # 로컬 API 키와 모델 설정, Git 제외
│  ├─ .venv/                       # 로컬 가상환경, Git 제외
│  ├─ prompts/drug_answer.txt      # 실제 답변 생성 규칙
│  ├─ drugdata/
│  │  ├─ drugs.json                # 제품 기본정보 및 문서 연결 ID
│  │  ├─ documents/                # 제품별 근거 JSON
│  │  ├─ quality_report.json       # 원본 가공 품질 기록
│  │  ├─ dataset_report.json       # 원본 데이터 구성 기록
│  │  └─ answer.txt                # 제공받은 프롬프트 참고본, 실행하지 않음
│  ├─ chroma_data/                 # 로컬 벡터 저장소, Git 제외
│  ├─ tests/test_drug_service.py   # 자동 테스트
│  ├─ document_utils.py           # 이전 일반 문서 처리 코드
│  └─ data/                        # 이전 SSAFY 학습 자료, 현재 검색에 미사용
├─ AJAX/                           # 통신 방식 학습 예제
└─ artifacts/                      # 화면 캡처와 검증 기록
```

## 6 요청 처리 흐름

```text
사용자 질문 → JavaScript fetch → FastAPI POST /drug-chat
  ├─ 단순 인사 → 고정 응답 반환
  └─ 일반 질문 → GMS로 약명·질문 유형 추출
        ├─ 약 이름 있음 → 해당 제품 후보로 검색 제한
        └─ 증상 질문 → 효능·효과의 핵심 단어 검색
                            └─ 일치 자료 없으면 임베딩·벡터 검색
      → 검색 근거와 답변 규칙을 GMS에 전달
      → 답변·근거 번호·원문 주소 반환 → 화면 표시
```

일반적인 자연어 질문에서는 질문 해석과 답변 생성에 각각 텍스트 API를 호출합니다. 임베딩 호출 여부는 검색 경로에 따라 달라집니다. 문서 색인은 서버 시작 시 준비하며, 요청마다 전체 자료를 다시 임베딩하지 않습니다.

## 7 API

| 메서드 | 경로 | 설명 |
|---|---|---|
| GET | `/drugs` | 제품 목록과 검색 대상·보류 문서 요약 |
| POST | `/drug-chat` | 자연어 질문과 답변 |
| GET | `/docs` | FastAPI API 시험 화면 |

요청 예시:

```json
{"message": "마그밀은 무슨 약이야?"}
```

`drug_id`는 기존 API 호환을 위한 선택 항목입니다. 현재 화면에서는 전달하지 않습니다. 응답은 `answer`, `source`, `rag_used`, `references`를 포함하며 일상 대화에는 `response_kind: "social"`이 추가됩니다.

이전 `/chat`, `/search`, `/integrated-chat`, `/upload`, `/documents`는 HTTP 410으로 비활성화되어 있습니다. 최종 버전은 웹 파일 업로드 대신 검토된 `drugdata` 자료를 사용합니다.

## 8 데이터와 제한 사항

현재 233개 제품과 932개 상세 문서 중 827개 문서를 검색에 사용합니다.

| 검색 보류 사유 | 문서 수 |
|---|---:|
| 표 구조 검토 필요 | 75 |
| 본문 10,000자 초과 | 20 |
| 임베딩 입력 8,000토큰 초과 | 10 |
| 합계 | 105 |

이 숫자는 현재 로더가 순서대로 분류한 결과입니다. 원본 데이터 보고서와 현재 검색 대상 수는 서로 다른 단계의 값일 수 있습니다.

- 제품별 허가자료를 정리한 로컬 데이터이며, 전체 의약품을 포괄하지 않습니다.
- 병원 약명에서 찾은 제품 후보를 포함하지만 실제 병원 채택 제품으로 확정한 목록은 아닙니다.
- 문서 전체를 검색 단위로 사용합니다. 표와 긴 문서의 구조를 보존하는 청킹은 후속 과제입니다.
- 검색은 일부 후보만 반환합니다. 검색 자료가 없다는 사실이 의학적으로 금기나 위험이 없다는 뜻은 아닙니다.
- 출처 목록은 모델에 전달한 문서 목록입니다. 모든 주장과 인용의 일치 여부를 자동 검증한 결과가 아닙니다.
- 대화 기록을 다음 요청에 전달하지 않아 “그 약은?” 같은 후속 질문은 충분히 해석하지 못할 수 있습니다.
- 약명 해석, 부분 일치 및 검색 결과에 오류가 있을 수 있습니다. 모델 프롬프트는 완전한 정확성 보장이 아닙니다.
- 자료 또는 임베딩 설정 변경 시 새 컬렉션을 만들며 이전 컬렉션은 자동 삭제하지 않습니다.

## 9 테스트와 확인 방법

`Live` 폴더에서 실행합니다.

```powershell
.\servers\.venv\Scripts\python.exe -m unittest discover -s servers/tests -v
.\servers\.venv\Scripts\python.exe -m py_compile servers/main.py servers/drug_service.py
node --check front/script_v4.js
```

자동 테스트 6개는 제품별 검색 격리, 벡터 재사용 및 데이터 변경, API 입력 검증, 자연어 약명 처리, 증상 검색의 효능 문서 우선, 일상 대화 처리를 확인합니다. 테스트는 가짜 임베딩과 답변을 사용하여 GMS 호출을 하지 않습니다. 단, 최초 토크나이저 사전 다운로드에는 인터넷 연결이 필요할 수 있습니다.

실제 GMS에서는 약 소개·보관방법·변비 증상 질문의 응답과 원문 표시, 할인 가격처럼 자료에 없는 질문의 확인 불가 응답을 확인했습니다. 이는 대표 사례 검증이며 전체 의약품에 대한 정확도 평가가 아닙니다.

## 10 자주 발생하는 오류

| 증상 | 확인 또는 해결 방법 |
|---|---|
| `No module named ...` | `.venv`의 Python으로 패키지를 설치하고 실행했는지 확인 |
| `GMS_KEY가 없습니다` | `servers/.env`에 실제 키를 설정하고 서버 재시작 |
| GMS 인증 실패 | API 키의 유효성 확인 |
| 사용량 한도 오류 | GMS 계정 사용량 및 한도 확인 |
| `WinError 10048` | 같은 포트의 기존 서버를 종료하거나 이미 열린 화면 사용 |
| `Failed to fetch` | 8000번 API 서버가 준비 완료 상태인지 확인 |
| 문서 누락 오류 | `drugs.json`의 연결 ID와 `documents` 파일을 함께 복사했는지 확인 |
| 화면이 이전 모습 | `Ctrl+F5`로 캐시를 무시하고 새로고침 |

## 11 향후 개선

- 제품 별칭·오타 처리와 대화 맥락 유지
- 표 검증 및 절 단위 청킹으로 보류 문서 활용
- 데이터 개정 이력, 최신성 확인, 변경 부분만 재색인
- 근거와 답변의 일치 검증 및 질문 유형별 평가 세트 구축
- 응답 시간과 API 사용량 측정, 불필요한 호출 감소

## 12 제출 및 공유 시 확인

실행 소스, 필요한 의약품 데이터, 이 README와 고찰 보고서를 포함합니다. `.env`, `.venv`, 로컬 벡터 저장소, 개인 설정이나 키가 포함된 백업은 제출하지 않습니다. 배경 이미지와 데이터의 이용 조건도 제출·공개 범위에 맞게 확인합니다.
