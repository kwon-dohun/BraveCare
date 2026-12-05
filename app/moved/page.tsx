import Link from "next/link";
import Mascot, { Logo } from "@/components/Mascot";

export const metadata = { title: "주소가 바뀌었어요 · 씩씩케어", robots: { index: false } };

// 예전 구성원 ID 주소(/c/<UUID>, /m/<UUID>)로 들어온 사람에게 보여 준다. 보안상 옛 ID를 새 토큰으로 바꿔 주지 않고 안내만 한다.
export default function Moved() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-10">
      <Logo />
      <div className="mt-8 flex justify-center rounded-3xl bg-accent-soft pt-6">
        <Mascot size={104} mood="rest" className="-mb-4" />
      </div>
      <h1 className="mt-7 text-title font-display">주소가 바뀌었어요</h1>
      <p className="mt-2 text-callout text-muted">
        안전을 위해 가족 주소 방식을 바꿨어요. 처음 만든 가족에게 초대 링크를 다시 받아 주세요. 할 일과 기록은 그대로 남아 있어요.
      </p>
      <Link href="/" className="mt-6 flex items-center justify-center rounded-full bg-accent-soft px-5 py-3 font-semibold text-accent">첫 화면으로</Link>
    </main>
  );
}
