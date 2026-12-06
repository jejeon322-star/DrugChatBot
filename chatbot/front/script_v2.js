// =====================================================================
// Step 2. 검색 — "GPT 없이, 문서에서 질문과 가장 비슷한 조각을 찾아낸다"
// ---------------------------------------------------------------------
// [이 Step의 의미]
//   RAG의 R(Retrieval, 검색)만 따로 떼어 눈으로 확인하는 단계입니다.
//   GPT는 부르지 않고, 서버가 문서 조각(청크) 중 질문과 '뜻이 가장 비슷한' 것을 골라 그대로 보여줍니다.
//   → 답이 문장으로 다듬어지지 않고 문서 원문 그대로 나오는 것이 정상입니다.
//
// [배우는 것]  같은 화면에서 API 주소만 바꾸기, 응답의 여러 값 활용하기, console.table  
//
// [사용하는 API]  POST /search
//     요청 {"message": "질문"}
//     응답 {
//       "answer":    "가장 비슷한 문서 조각" (기준 미만이면 "관련된 내용을 찾을 수 없습니다."),
//       "score":     0.45,                  ← 1등 조각의 유사도 (1에 가까울수록 비슷)
//       "source":    "SSAFY_GUIDE.md",      ← 기준 미만이면 null
//       "threshold": 0.22,                  ← 서버의 기준값 (SIMILARITY_THRESHOLD)
//       "results":   [{text, source, score}, ...]   ← 상위 후보 3개
//     }
//
// [확인할 것]
//   - "공가는 며칠까지 쓸 수 있어?" → 문서 조각 + "출처: SSAFY_GUIDE.md · 유사도 0.xx"
//   - "파스타 맛있게 만드는 법"      → "관련된 내용을 찾을 수 없습니다" + "(기준 0.22 미만)"
//   - F12 → Console 의 표: 후보 3개와 점수
//
// [AI 관점 — 이 Step의 핵심]
//   임베딩 : 문장을 숫자 목록(벡터)으로 바꾸는 것. 뜻이 비슷한 문장은 비슷한 숫자가 됩니다.
//   유사도 : 두 벡터가 얼마나 같은 방향인지 (코사인 유사도). 서버는 이걸 NumPy로 직접 계산합니다.
//   기준값 : 몇 점부터 "관련 있다"고 볼지 사람이 정한 값.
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
