"use client";

// 번호 묶음 전체 선택 · 해제. 가장 가까운 [data-grp] 안의 번호 체크를 한꺼번에 바꾸고 미리보기를 다시 그린다.
export default function GroupToggle({ all, label }: { all: boolean; label?: [string, string] }) {
  const [on, off] = label ?? ["전체 선택", "선택 해제"];
  return (
    <button
      type="button"
      className="ws-grp-all"
      data-all={all ? "" : undefined}
      onClick={(e) => {
        const box = e.currentTarget.closest("[data-grp]");
        if (!box) return;
        const ins = [...box.querySelectorAll<HTMLInputElement>('input[type="checkbox"][name="no"]')];
        const next = !ins.every((i) => i.checked);
        for (const i of ins) i.checked = next;
        e.currentTarget.form?.requestSubmit();
      }}
    >
      {all ? off : on}
    </button>
  );
}
