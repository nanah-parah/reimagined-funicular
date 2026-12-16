import type { Me } from "@/lib/platform/session";
import type { LogRow, SmsState } from "@/lib/platform/attendanceSms";
import { KIND_LABEL, maskPhone, prettyPhone, SMS_HEAD } from "@/lib/platform/sms";
import { kstTime } from "@/lib/platform/attendance";
import { smsResendAction, smsSwitchAction, smsTestAction } from "../d/attendance/actions";

// 출결 화면 맨 아래 · 학부모 출결 문자. 원장만 켜고 끄고 시험 문자를 보낸다.
// 준비 세 단계(문자 표 · 솔라피 키 · 켜기)를 차례로 보이고, 오늘 나간 수와 실패를 적는다.

const NOTE: Record<string, string> = {
  on: "켰습니다. 지금부터 오늘 누르는 등원·하원이 학부모님께 나갑니다.",
  off: "껐습니다. 출결은 기록만 남습니다.",
  test: "시험 문자를 보냈습니다. 휴대폰에서 확인합니다.",
  sql: "문자 표가 아직 없습니다. 11_출결_문자.sql 을 먼저 실행합니다.",
  resent: "실패한 문자를 다시 보냈습니다.",
};

export default function SmsPanel({
  me, state, log, names, day, today, here, sp,
}: {
  me: Me; state: SmsState; log: LogRow[]; names: Map<string, string>; day: string; today: string; here: string; sp: { sms?: string; why?: string; n?: string };
}) {
  const lead = me.role === "director";
  const word = !state.sql || !state.keys ? "준비 중" : state.on ? "켜짐" : "꺼짐";
  const real = log.filter((r) => r.kind !== "test");
  const sent = real.filter((r) => r.status === "sent").length;
  const failed = real.filter((r) => r.status === "failed");

  if (!lead) {
    return (
      <p className="p-note" id="sms">
        학부모 출결 문자 · {word}. {state.on && state.keys ? "오늘 누르는 등원·하원이 학부모님께 한 줄로 나갑니다. 결석과 시각 고치기는 나가지 않습니다." : "지금은 기록만 남습니다."}
      </p>
    );
  }

  return (
    <section className="p-sms" id="sms" aria-label="학부모 출결 문자">
      <div className="p-sms-h">
        <h3 className="p-h2">학부모 출결 문자</h3>
        <span className="p-sms-state" data-on={state.on && state.keys && state.sql ? "" : undefined}>{word}</span>
        {state.keys && state.sql ? (
          <form action={smsSwitchAction}>
            <input type="hidden" name="back" value={here} />
            <input type="hidden" name="on" value={state.on ? "0" : "1"} />
            <button className="p-btn p-btn-line">{state.on ? "끄기" : "켜기"}</button>
          </form>
        ) : null}
      </div>

      {sp.sms && NOTE[sp.sms] ? <p className="p-note" role="status">{NOTE[sp.sms]}{sp.sms === "resent" && sp.n ? ` ${sp.n}통.` : ""}</p> : null}
      {sp.sms === "testfail" ? <p className="p-alert" role="alert" style={{ color: "var(--ember)" }}>시험 문자가 나가지 않았습니다 · {sp.why || "까닭 모름"}</p> : null}

      <dl className="p-sms-dl">
        <dt>문안</dt>
        <dd><code>{SMS_HEAD} 김가원 18:02 등원</code> <code>{SMS_HEAD} 김가원 21:40 하원</code></dd>
        <dt>나가는 때</dt>
        <dd>오늘 누른 등원·하원만, 한 사람에게 하루 한 번씩. 결석, 지난 날, 시각 고치기는 나가지 않습니다.</dd>
        <dt>받는 분</dt>
        <dd>관리 › 원생에서 학부모 번호에 &lsquo;출결 문자&rsquo;가 켜진 분.</dd>
        <dt>준비</dt>
        <dd>
          <ol className="p-sms-steps">
            <li data-done={state.sql ? "" : undefined}>문자 표 · Supabase 에서 11_출결_문자.sql</li>
            <li data-done={state.keys ? "" : undefined}>
              솔라피 키와 중계 · Vercel 환경 변수 SOLAPI_API_KEY, SOLAPI_API_SECRET, SOLAPI_SENDER, SOLAPI_RELAY_URL, SOLAPI_RELAY_TOKEN
              {state.sender ? <> · 발신번호 {prettyPhone(state.sender)}</> : null}
            </li>
            <li data-done={state.on ? "" : undefined}>시험 문자로 확인한 뒤 켜기</li>
          </ol>
        </dd>
      </dl>

      {state.keys && state.sql ? (
        <form action={smsTestAction} className="p-sms-test">
          <input type="hidden" name="back" value={here} />
          <input name="to" type="tel" inputMode="tel" placeholder="010-0000-0000" aria-label="시험 문자 받을 번호" required />
          <button className="p-btn p-btn-line">시험 문자 보내기</button>
        </form>
      ) : null}

      {state.sql && (real.length || log.length) ? (
        <div className="p-sms-log">
          <p className="p-note">
            {day === today ? "오늘" : "이날"} 나간 출결 문자 <b>{sent}</b>통{failed.length ? <> · 실패 <b style={{ color: "var(--ember)" }}>{failed.length}</b>통</> : null}
          </p>
          {failed.length ? (
            <>
              <ul className="p-sms-fail">
                {failed.map((r) => (
                  <li key={r.id}>
                    {names.get(r.student_id ?? "") ?? "학생"} {KIND_LABEL[r.kind as "in" | "out"]} · {maskPhone(r.to_phone)} · {r.error || "까닭 모름"}
                  </li>
                ))}
              </ul>
              <form action={smsResendAction}>
                <input type="hidden" name="back" value={here} />
                <input type="hidden" name="day" value={day} />
                <button className="p-btn p-btn-line">실패한 문자 다시 보내기</button>
              </form>
            </>
          ) : null}
          {log.filter((r) => r.kind === "test").slice(0, 3).map((r) => (
            <p key={r.id} className="p-note">시험 문자 {kstTime(r.at)} · {maskPhone(r.to_phone)} · {r.status === "sent" ? "접수됨" : r.status === "failed" ? `실패 · ${r.error}` : "보내는 중"}</p>
          ))}
        </div>
      ) : null}
    </section>
  );
}
