// 화면을 서버에서 그리는 동안 곧바로 보이는 자리. 메뉴를 누르면 기다림 없이 이 줄이 먼저 온다.
export default function Loading() {
  return (
    <div className="p-loading" role="status" aria-live="polite">
      <span className="p-loading-bar" />
      <span className="sr-only">불러오는 중</span>
    </div>
  );
}
