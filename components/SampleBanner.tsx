import Link from "next/link";

/**
 * 샘플을 보고 있다는 사실을 화면에서 지우지 않는다.
 * 사본을 사본이라고 표시하는 자리다 — 운영앱이 매출 source 를 남기는 것과 같은 이유.
 */
export default function SampleBanner({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <div className="notice sample">
      <strong>샘플 데이터입니다.</strong> 화면을 눌러보라고 지어낸 숫자이고 파인데이즈 실적이 아닙니다.
      상품명·브랜드도 전부 가짜입니다. 심포니 프로에서 뽑은 파일을{" "}
      <Link href="/upload" style={{ textDecoration: "underline" }}>
        업로드
      </Link>
      하면 실제 숫자로 바뀝니다. 샘플은{" "}
      <Link href="/uploads" style={{ textDecoration: "underline" }}>
        업로드 이력
      </Link>
      에서 지울 수 있습니다.
    </div>
  );
}
