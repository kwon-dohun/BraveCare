// 챗봇 모델 호출. 질문에 따라 강한 모델(기본 gpt-4o)과 가벼운 모델(기본 gpt-4.1-mini) 중 하나를 먼저 쓰고,
// 한도 초과(429)·서버 오류·시간 초과·모델 없음이면 다른 쪽으로 한 번 더 시도한다(먹통 방지). 키가 틀린 경우(401·403)는 넘어가지 않는다.
// 서버 전용 파일(server-only)이 아니라서 평가 스크립트도 같은 호출을 쓴다. 키·질문 내용은 로그에 남기지 않는다.
export type Part = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string; detail: "high" } };

// gpt-4o·4.1 계열은 2027-01-14 API 종료. luna는 93문항 평가 93/93 통과(2026-12-01)라 둘 다 luna로 둔다
export const strongModel = () => process.env.GPT_MODEL ?? "gpt-6-luna"; // 이 모델이 계정에서 안 되면 .env.local에 GPT_MODEL로 바꾼다
export const lightModel = () => process.env.GPT_LIGHT_MODEL ?? "gpt-6-luna";
const ATTEMPT_MS = 25_000; // 두 번 시도해도 서버 제한(60초) 안에 끝나게

export interface LlmResult { text: string; model: string; fellBack: boolean; usage?: { prompt_tokens: number; completion_tokens: number; prompt_tokens_details?: { cached_tokens?: number } } }

// prefer: 먼저 쓸 쪽. only: 이 모델만 쓰고 넘어가지 않는다(평가용)
export async function chatJson(system: string, user: Part[], opts: { prefer?: "strong" | "light"; only?: string; key?: string } = {}): Promise<LlmResult | null> {
  const key = opts.key ?? process.env.GPT_API_KEY;
  const first = opts.only ?? (opts.prefer === "light" ? lightModel() : strongModel());
  const second = opts.only ? undefined : opts.prefer === "light" ? strongModel() : lightModel();
  const order = [first, ...(second ? [second] : [])]; // 두 모델이 같아도 한 번 더 시도한다(일시 오류 대비)
  for (let i = 0; i < order.length; i++) {
    try {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        // GPT-6 계열은 temperature 0을 거부한다(기본값 1만 허용)
        body: JSON.stringify({ model: order[i], ...(/^gpt-4/.test(order[i]) && { temperature: 0 }), response_format: { type: "json_object" }, messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
        signal: AbortSignal.timeout(ATTEMPT_MS),
      });
      if (res.ok) {
        const j = await res.json();
        return { text: j.choices?.[0]?.message?.content ?? "", model: order[i], fellBack: i > 0, usage: j.usage };
      }
      console.error("OpenAI 호출 실패", order[i], res.status, (await res.text()).slice(0, 200));
      if (res.status === 401 || res.status === 403) return null; // 키 문제는 다른 모델로 넘어가도 같다
    } catch (e) {
      console.error("OpenAI 호출 실패", order[i], e instanceof Error ? e.name : "unknown");
    }
  }
  return null;
}
