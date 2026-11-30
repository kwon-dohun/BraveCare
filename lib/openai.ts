import "server-only";

// 서류 사진 읽기는 따로 고른 모델을 쓴다. 챗봇 모델 고르기는 llm-call.ts.
// gpt-4.1-mini는 2027-01-14 API 종료. 가짜 약봉투 24장 비교(2026-12-01): 흐림 경고를 통과하는 사진에서 약 이름 4.1-mini 66/66, luna low 64/66.
// luna는 생각을 먼저 해서 첫 글자가 늦다(기본값 평균 8초) → reasoning_effort low(평균 4초, 최대 7초)
const SCAN_MODEL = process.env.SCAN_MODEL ?? "gpt-6-luna";
export const hasModel = () => !!process.env.GPT_API_KEY;

import type { Part } from "./llm-call.ts";

// 챗봇 호출(llm-call.ts의 chatJson)과 같은 호출을 스트리밍으로 받는다. 글자가 올 때마다 지금까지 받은 전체를 onText로 알린다.
// 사람이 사진 한 장에 오래 기다리지 않게: 첫 글자가 FIRST_MS 안에 안 오면 멈춘 연결로 보고 한 번 다시 건다. 어떻게 해도 전체 TOTAL_MS를 넘기지 않는다.
const FIRST_MS = 10_000;
const TOTAL_MS = 18_000;

export async function streamJson(system: string, user: Part[], onText: (acc: string) => void): Promise<string | null> {
  const deadline = Date.now() + TOTAL_MS;
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await streamOnce(system, user, onText, deadline, attempt === 0 ? FIRST_MS : 0);
    if (r !== "STALL") return r;
  }
  return null;
}

async function streamOnce(system: string, user: Part[], onText: (acc: string) => void, deadline: number, firstMs: number): Promise<string | null | "STALL"> {
  const ctl = new AbortController();
  let stalled = false;
  const total = setTimeout(() => ctl.abort(), Math.max(1, deadline - Date.now()));
  let first = firstMs > 0 ? setTimeout(() => { stalled = true; ctl.abort(); }, firstMs) : undefined;
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.GPT_API_KEY}` },
      body: JSON.stringify({
        // GPT-6는 temperature 0·max_tokens를 거부한다. gpt-4 계열은 reasoning_effort를 거부한다
        model: SCAN_MODEL, ...(/^gpt-4/.test(SCAN_MODEL) ? { temperature: 0 } : { reasoning_effort: "low" }), response_format: { type: "json_object" }, stream: true,
        max_completion_tokens: 4000, // 정상 서류는 생각 포함 1,000토큰 안쪽. 읽을 게 없거나 엉킨 사진에서 끝없이 쓰는 걸 막는 상한
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
      }),
      signal: ctl.signal,
    });
    if (!res.ok || !res.body) {
      console.error("OpenAI 호출 실패", res.status, (await res.text()).slice(0, 300));
      return null;
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "", acc = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop() ?? "";
      for (const l of lines) {
        if (!l.startsWith("data: ") || l.startsWith("data: [DONE]")) continue;
        const d = JSON.parse(l.slice(6)).choices?.[0]?.delta?.content;
        if (d) { clearTimeout(first); first = undefined; acc += d; onText(acc); }
      }
    }
    return acc;
  } catch (e) {
    if (stalled) return "STALL";
    console.error("OpenAI 호출 실패", e instanceof Error ? e.name : "unknown");
    return null;
  } finally {
    clearTimeout(total);
    clearTimeout(first);
  }
}
