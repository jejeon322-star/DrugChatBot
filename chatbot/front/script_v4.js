// 약 이름이나 증상을 자연어로 질문합니다.
const API_BASE_URL = "http://localhost:8000";
const chatWindow = document.getElementById("chat-window");
const inputElement = document.getElementById("user-input");
const sendButton = document.getElementById("send-btn");
let sending = false;
inputElement.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.isComposing) sendMessage();
});

async function sendMessage() {
    const userMessage = inputElement.value.trim();
    if (!userMessage || sending) return;
    addMessage(userMessage, "user");
    inputElement.value = "";
    sending = true;
    sendButton.disabled = true;
    const loading = addMessage("질문에 맞는 의약품 자료를 찾아보고 있어요.", "loading");
    try {
        const response = await fetch(`${API_BASE_URL}/drug-chat`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message: userMessage })
        });
        showRagAnswer(await parseResponse(response));
    } catch (error) {
        console.error(error);
        addMessage("오류가 발생했어요: " + error.message, "error");
    } finally {
        loading.remove();
        sending = false;
        sendButton.disabled = false;
        inputElement.focus();
    }
}

function showRagAnswer(data) {
    if (data.response_kind === "social") {
        addMessage(data.answer, "bot");
        return;
    }
    const bubble = addMessage(data.answer, "bot", "참고 자료: " + data.source);
    const badge = document.createElement("span");
    badge.classList.add("badge", data.rag_used ? "badge-doc" : "badge-general");
    badge.textContent = data.rag_used ? "제품 자료 조회" : "검색 가능한 자료 없음";
    bubble.prepend(badge);
    for (const reference of data.references || []) {
        let sourceUrl = null;
        try {
            const parsed = new URL(reference.source_url);
            if (["https:", "http:"].includes(parsed.protocol)) sourceUrl = parsed.href;
        } catch { /* 원문 주소가 없으면 제목만 표시합니다. */ }
        const element = document.createElement(sourceUrl ? "a" : "div");
        element.className = "source-link";
        element.textContent = `검색 자료: [${reference.evidence_id}] ${reference.source}`;
        if (sourceUrl) {
            element.href = sourceUrl;
            element.target = "_blank";
            element.rel = "noopener noreferrer";
        }
        if (reference.collected_at) element.title = "수집 시각 (개정일 아님): " + reference.collected_at;
        bubble.appendChild(element);
    }
    chatWindow.scrollTop = chatWindow.scrollHeight;
}

function addMessage(text, type, sourceText) {
    const bubble = document.createElement("div");
    bubble.classList.add("message", type);
    bubble.textContent = text;
    if (sourceText) {
        const source = document.createElement("div");
        source.className = "source-tag";
        source.textContent = sourceText;
        bubble.appendChild(source);
    }
    chatWindow.appendChild(bubble);
    chatWindow.scrollTop = chatWindow.scrollHeight;
    return bubble;
}

async function parseResponse(response) {
    const data = await response.json();
    if (!response.ok) {
        const detail = typeof data.detail === "string" ? data.detail : "입력값 또는 서버 상태를 확인하세요.";
        throw new Error(detail);
    }
    return data;
}

