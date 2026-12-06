// =====================================================================
// Step 3. 추가 — "내 문서를 넣으면, 챗봇이 찾을 수 있는 범위가 넓어진다"
// ---------------------------------------------------------------------
// [이 Step의 의미]
//   Step 2의 form 업로드는 페이지가 서버로 갔다 돌아오면서 채팅이 모두 사라졌습니다.
//   이번에는 JavaScript(fetch)로 파일을 보내서, 화면은 그대로 둔 채 업로드하고 결과를 바로 보여줍니다.
//   그리고 업로드 '전/후'에 같은 질문을 해서, 문서가 늘어나면 검색 결과가 달라지는 것을 확인합니다.
//
// [배우는 것]  form 제출 가로채기(preventDefault), FormData로 파일 보내기, GET 요청, classList.toggle   (F604)
//
// [사용하는 API]
//   POST /upload     (form-data, 필드 이름 "file")
//       응답 {"success": true, "message": "'메모.txt' 학습 완료! (1개 청크)", "filename": "메모.txt", "chunks_added": 1}
//       실패 {"detail": "지원하지 않는 파일 형식입니다. ..."}
//   GET  /documents
//       응답 {"documents": [{"source": "SSAFY_GUIDE.md", "chunks": 47}, ...], "total_chunks": 48}
//   POST /search     (채팅은 Step 2와 동일)
//
// [확인할 것]
//   1. 업로드 전: "오늘의 가장 멋진 교육생은 누구야?" → 관련 내용 없음
//   2. 메모 파일 업로드 → "학습 완료! (1개 청크)" + 문서 목록에 추가
//   3. 업로드 후: 같은 질문 → 메모 내용이 검색됨
//   4. .docx 같은 지원하지 않는 파일 → 빨간 글씨로 실패 이유
//
// [AI 관점]
//   업로드하는 순간 서버에서는  ① 청크로 자르기 → ② 임베딩(벡터) → ③ 벡터 DB 저장  이 일어납니다.
//   화면의 "(N개 청크)"가 그 결과입니다.
//   AI 모델을 다시 훈련(파인튜닝)한 것이 아니라, '검색할 자료'를 추가한 것뿐이라는 점이 중요합니다.
//
// ※ 채팅은 계속 /search를 사용합니다 → 방금 올린 문서가 검색되는지 바로 확인해보세요.
// =====================================================================
const API_BASE_URL = "http://localhost:8000";

// 자주 쓰는 화면 요소는 미리 찾아둡니다.
const chatWindow = document.querySelector("#chat-window")
const inputElement = document.querySelector("#user-input")
const sendButton = document.querySelector("#send-btn")

const uploadPanel = document.getElementById("upload-panel");
const uploadToggle = document.getElementById("upload-toggle");
const uploadForm = document.getElementById("upload-form");
const uploadStatus = document.getElementById("upload-status");
const docList = document.getElementById("doc-list");

inputElement.addEventListener("keydown", function (event) {
    if (event.key === "Enter" && !event.isComposing) {
        sendMessage();
    }
});

// ① JS가 동작하면 패널을 접은 상태로 시작하고, 버튼으로 열고 닫습니다.
uploadPanel.classList.add("hidden");
uploadToggle.addEventListener("click", function () {
    const isHidden = uploadPanel.classList.toggle("hidden");   // toggle()은 적용 후 상태(true/false)를 돌려줌
    uploadToggle.textContent = isHidden ? "문서 추가" : "닫기";
});

// ② form 제출 가로채기
uploadForm.addEventListener("submit", async function (event) {
    event.preventDefault();   // 기본 동작(서버 주소로 페이지 이동)을 막습니다.

    const formData = new FormData(uploadForm);   // <input type="file" name="file">의 파일이 담김
    const submitButton = uploadForm.querySelector("button");

    setUploadStatus("업로드 및 학습 중... (문서가 크면 시간이 걸려요)", "loading");
    submitButton.disabled = true;

    try {
        // FormData를 보낼 때는 Content-Type을 직접 쓰지 않습니다.
        // (브라우저가 multipart/form-data와 구분자(boundary)를 자동으로 붙여줌)
        const response = await fetch(`${API_BASE_URL}/upload`, {
            method: "POST",
            body: formData,
        });
        const data = await parseResponse(response);

        // ③ 성공 표시 + 채팅창에도 안내
        setUploadStatus(data.message, "success");
        uploadForm.reset();
        addMessage(`'${data.filename}' 문서를 학습했어요. 이제 이 문서 내용으로 질문해보세요!`, "bot");
        loadDocuments();
    } catch (error) {
        console.error("업로드 오류:", error);
        setUploadStatus("오류가 발생했어요: " + error.message, "error");
    } finally {
        submitButton.disabled = false;
    }
});

// ③ 상태 메시지 표시: state는 "loading" | "success" | "error" (style.css의 #upload-status.xxx)
function setUploadStatus(message, state) {
    uploadStatus.textContent = message;
    uploadStatus.className = state;
}

// ④ 학습된 문서 목록 불러오기
async function loadDocuments() {
    try {
        const response = await fetch(`${API_BASE_URL}/documents`);
        const data = await parseResponse(response);

        const names = data.documents.map(function (doc) {
            return `${doc.source}(${doc.chunks})`;   // 파일명(청크 수)
        });
        docList.textContent = names.length > 0
            ? "학습된 문서: " + names.join(", ")
            : "학습된 문서가 없습니다.";
    } catch (error) {
        docList.textContent = "";   // 서버가 꺼져 있으면 목록은 표시하지 않음
    }
}

loadDocuments();   // 페이지가 열리면 한 번 불러오기




// async function: 안에서 await를 쓸 수 있는 함수
//    await = "이 작업(응답)이 끝날 때까지 기다렸다가 다음 줄로" → .then() 없이 위에서 아래로 읽힘
async function sendMessage() {
  const userMessage = inputElement.value.trim();
  //유저의 메시지가 없거나, 이전 답변을 기다리고 있는 상태라면... 이번 메시지 요청은 종료하겠다.
  if(userMessage === "" || sendButton.disabled) {
    return;
  }

  // 1. 내 질문을 화면에 표시하고 입력창 비우기
  addMessage(userMessage, "user")
  inputElement.value = ""


  // 2. 로딩 표시
  setLoading(true)
  const loadingMeaasage = addMessage("문서를 찾고 있다.", "loading")

  // try { 시도할 코드 } catch { 실패하면 } finally { 성공·실패 상관없이 마지막에 }
  try {
    // 3. 서버로 질문 보내기 (await: 응답이 올 때까지 기다림)
    const response = await fetch(`${API_BASE_URL}/search`, {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({message: userMessage})
    })

    const data = await parseResponse(response)
      // 4. AI 답변을 화면에 표시
    showSearchResult(data);
    } catch (error) {
    // 5. 오류 안내
    console.error("오류 발생", error)
    addMessage("오류가 발생해써요."+error.message, "error")
  } finally {
    // 성공하든 실패하든 로딩 표시는 정리
    loadingMeaasage.remove()
    setLoading(false)
    inputElement.focus()
  }
}
function showSearchResult(data){
    console.table(data.results); //후보들을 콘솔창에서 확인 해보자.
    
    let sourceText = ""
    if(data.source) {
        sourceText = `출처: ${data.source} / 유사도 ${data.score.toFixed(2)}`
    }
    addMessage(data.answer, "bot", sourceText)
}



// 말풍선 하나를 채팅창에 추가하고, 만든 div를 돌려줍니다.
// type: "user" | "bot" | "loading" | "error"  → style.css의 클래스 이름과 같습니다.
function addMessage(text, type, sourceText) {
  const divTag = document.createElement("div")   //<div></div> 화면에는 없어요.
  divTag.classList.add("message", type)
  divTag.textContent = text
  if(sourceText){
    const sourceTag = document.createElement("div")
    sourceTag.classList.add("source-tag")
    sourceTag.textContent = sourceText
    divTag.appendChild(sourceTag)
  }
  chatWindow.appendChild(divTag)
  chatWindow.scrollTop = chatWindow.scrollHeight //새메시지가 보이도록 스크롤 조정
  return divTag
}

// 응답을 JSON으로 바꾸고, 실패(4xx/5xx)면 서버가 보낸 이유로 오류를 던집니다.
async function parseResponse(response) {
  const data = await response.json();
  console.log(data)
  if(!response.ok){
    throw new Error(data.detail || data.message || "서버 오류")
  }
  return data
}

// 답변을 기다리는 동안 전송 버튼을 잠급니다. (중복 전송 방지)
function setLoading(isLoading) {
  sendButton.disabled = isLoading
}