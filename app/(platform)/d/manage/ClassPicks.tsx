import type { ClassChoice } from "./EditPersonForm";

// 선생님이 맡을 반(원장 12-16) — 반 편성의 반 목록에서 고른다. 고른 반의 담당이 이 선생님으로 바뀌고,
// 반 편성 화면에도 그대로 보인다. 다른 선생님이 맡던 반을 고르면 담당이 옮겨 온다(이름으로 미리 알린다).
export default function ClassPicks({ classes, who }: { classes: ClassChoice[]; who?: string }) {
  if (classes.length === 0) return <p className="p-note">아직 반이 없습니다. 반은 반 편성에서 먼저 만듭니다.</p>;
  return (
    <div role="group" aria-label="맡을 반">
      <span className="p-field-label">맡을 반 · 여러 반 가능</span>
      <input type="hidden" name="classPicksShown" value="1" />
      <div className="p-class-picks">
        {classes.map((c) => {
          const mine = !!who && c.teacherId === who;
          const other = c.teacherId && !mine ? c.teacherName : "";
          return (
            <label key={c.id} className="p-check">
              <input type="checkbox" name="classIds" value={c.id} defaultChecked={mine} />
              <span>
                {c.name}
                {other && <span className="p-muted"> · 지금 {other}</span>}
                {!!who && c.coId === who && <span className="p-muted"> · 지금 보조</span>}
              </span>
            </label>
          );
        })}
      </div>
    </div>
  );
}
