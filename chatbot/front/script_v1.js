// =====================================================================
// Step 1. 대화 — "Console에 찍히던 답을, 진짜 채팅 앱처럼 화면에 그린다"
// ---------------------------------------------------------------------
// [이 Step의 의미]
//   Step 0에서 뚫은 통로는 그대로 두고(/chat), '화면'을 만듭니다.
//   사용자가 쓰기 편한 채팅 앱이 되려면 말풍선 + 키보드 입력 + 기다리는 동안의 안내 + 오류 안내가 필요합니다.
//
// [배우는 것]  DOM 조작(createElement, classList, textContent), async/await, 이벤트, 오류 처리
//
// [사용하는 API]  POST /chat
//     요청 {"message": "질문"}  →  응답 {"answer": "GPT 답변"}
//     실패 시 응답 {"detail": "실패 이유"}  (예: "GMS 인증 실패: ...")
//
//
// [확인할 것]
//   - 질문 → 오른쪽 파란 말풍선, 답변 → 왼쪽 회색 말풍선
//   - 서버를 끄고(Ctrl+C) 질문 → 빨간 말풍선 "서버에 연결할 수 없어요..."
//
// [AI 관점]
//   GPT는 답을 한 글자씩(토큰 단위로) 만들어서 몇 초가 걸립니다.
//   그래서 '기다리는 중' 표시와 중복 전송 방지가 AI 서비스 화면에서 특히 중요합니다.
// =====================================================================

const API_BASE_URL = "http://localhost:8000";

// 자주 쓰는 화면 요소는 미리 찾아둡니다.
const chatWindow = document.querySelector("#chat-window")
const inputElement = document.querySelector("#user-input")
const sendButton = document.querySelector("#send-btn")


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
  const loadingMeaasage = addMessage("답변을 생성하고 있어요", "loading")

  // try { 시도할 코드 } catch { 실패하면 } finally { 성공·실패 상관없이 마지막에 }
  try {
    // 3. 서버로 질문 보내기 (await: 응답이 올 때까지 기다림)
    const response = await fetch(`${API_BASE_URL}/chat`, {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({message: userMessage})
    })

    const data = await parseResponse(response)
      // 4. AI 답변을 화면에 표시
    addMessage(data.answer, "bot")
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

// 말풍선 하나를 채팅창에 추가하고, 만든 div를 돌려줍니다.
// type: "user" | "bot" | "loading" | "error"  → style.css의 클래스 이름과 같습니다.
function addMessage(text, type) {
  const divTag = document.createElement("div")   //<div></div> 화면에는 없어요.
  divTag.classList.add("message", type)
  divTag.textContent = text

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
