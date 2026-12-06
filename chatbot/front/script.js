// =====================================================================
// Step 0. 연결 — "화면에서 보낸 질문이 서버를 거쳐 GPT까지 갔다 돌아온다"
// ---------------------------------------------------------------------
// [이 Step의 의미]
//   챗봇을 만들기 전에, 먼저 '통로'가 뚫려 있는지 확인합니다.
//   화면은 아직 그대로이고, GPT 답변은 개발자 도구(F12) → Console 탭에만 찍힙니다.
//
// [배우는 것]  fetch로 서버에 요청 보내기, JSON 주고받기, .then() 체인
//
// [사용하는 API]  POST http://localhost:8000/chat
//     보내는 것(요청)  {"message": "질문"}
//     받는 것(응답)    {"answer": "GPT 답변"}
//
// [확인할 것]
//   1. 질문 입력 → '전송' 버튼 클릭
//   2. F12 → Console:  "GPT의 답변: ..."
//   3. F12 → Network → 'chat' 클릭 → Payload(보낸 JSON) / Response(받은 JSON)
//
// [AI 관점]
//   우리가 보내는 건 질문 한 줄뿐입니다. 서버(main.py)가 여기에 시스템 프롬프트를 붙여
//   GMS → GPT로 보내고, GPT의 답을 {"answer": ...}로 돌려줍니다.
//   "AI 기능도 결국 주소(API)로 요청하고 응답을 받는 것"이라는 점이 핵심입니다.
//
// 전체 흐름
//   입력창 → fetch(POST /chat) → FastAPI 서버 → GMS → GPT
//         ← JSON {"answer": "..."} ← 서버 ← GMS ← GPT
// =====================================================================

const API_BASE_URL = "http://localhost:8000"; // FastAPI 서버 주소 (servers/main.py)

// index.html의 전송 버튼에 onclick="sendMessage()"로 연결되어 있습니다.
function sendMessage() {
  // 1. 입력창에서 사용자가 입력한 텍스트 가져오기
  const inputElement = document.querySelector("#user-input");
  const userMessage = inputElement.value.trim(); // 앞뒤 공백 제거
  // 빈 메시지면 실행 안 함
  if(userMessage === ""){
    console.log("메시지를 입력해주세요.")
    return;
  }
  // 2. 서버로 메시지 보내기 (fetch API 사용)
  //    fetch(주소, 옵션) : 브라우저가 서버에 HTTP 요청을 보냄
  //      method  : "POST" = 데이터를 담아 보내는 방식
  //      headers : "내가 보내는 건 JSON이야"라고 서버에 알려줌
  //      body    : 실제로 보낼 내용 (JS 객체를 JSON 문자열로 바꿔서)
  fetch(`${API_BASE_URL}/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({message: userMessage})
  })
  .then(function(response){
    // 3. 서버 응답 확인 후 JSON으로 변환
    if(!response.ok){
      throw new Error("서버오류")
    }
    return response.json();
  })
  .then(function(data){
    console.log(data.answer)
    inputElement.value = ""
  })



  // 4. 콘솔에 결과 출력   (data = {answer: "..."})
}
