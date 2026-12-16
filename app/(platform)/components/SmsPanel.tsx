import type { Me } from "@/lib/platform/session";
import { QUEUE_MINUTES, type LogRow, type SmsState } from "@/lib/platform/attendanceSms";
import { KIND_LABEL, maskPhone, prettyPhone, SMS_HEAD } from "@/lib/platform/sms";
import { kstTime } from "@/lib/platform/attendance";
import { kstDay } from "@/lib/platform/ledger";
import { smsResendAction, smsSwitchAction, smsTestAction } from "../d/attendance/actions";

// 출결 화면 맨 아래 · 학부모 출결 문자. 원장만 켜고 끄고 시험 문자를 보낸다.
// 문자는 학원 맥(솔라피에 등록한 고정 IP)이 몇 초마다 가져가 보낸다. 그 맥의 상태와 준비 단계를 함께 보인다.

const NOTE: Record<string, string> = {
  on: "켰습니다. 지금부터 오늘 누르는 등원·하원이 학부모님께 나갑니다.",
  off: "껐습니다. 출결은 기록만 남습니다.",
  test: "시험 문자 대기. 학원 맥이 몇 초 안에 보냅니다. 새로 고침 뒤 아래 줄이 '접수됨'이면 휴대폰을 봅니다.",
  sql: "문자 표가 아직 없습니다. 11_출결_문자.sql 을 먼저 실행합니다.",
  resent: "오늘 실패한 문자를 다시 대기에 넣었습니다.",
};

const STATUS: Record<LogRow["status"], string> = { queued: "대기", sending: "보내는 중", sent: "접수됨", failed: "실패" };

function seen(iso: string | null) {
  if (!iso) return "아직 연결된 적 없음";
  const sameDay = kstDay(iso) === kstDay(new Date().toISOString());
  return `마지막 연결 ${sameDay ? "" : `${kstDay(iso).slice(5).replace("-", ".")} `}${kstTime(iso)}`;
}

export default function SmsPanel({
  me, state, log, names, day, today, here, sp,
}: {
  me: Me; state: SmsState; log: LogRow[]; names: Map<string, string>; day: string; today: string; here: string; sp: { sms?: string; why?: string; n?: string };
}) {
  const lead = me.role === "director";
  const { relay } = state;
  const word = !state.sql ? "준비 중" : !state.on ? "꺼짐" : relay.alive ? "켜짐" : "켜짐 · 학원 맥 꺼짐";
  const real = log.filter((r) => r.kind !== "test");
  const sent = real.filter((r) => r.status === "sent").length;
  const waiting = real.filter((r) => r.status === "queued" || r.status === "sending").length;
  const failed = real.filter((r) => r.status === "failed");

  if (!lead) {
    return (
      <p className="p-note" id="sms">
        학부모 출결 문자 · {word}. {state.on ? "오늘 누르는 등원·하원이 학부모님께 한 줄로 나갑니다. 결석과 시각 고치기는 나가지 않습니다." : "지금은 기록만 남습니다."}
      </p>
    );
  }

  return (
    <section className="p-sms" id="sms" aria-label="학부모 출결 문자">
      <div className="p-sms-h">
        <h3 className="p-h2">학부모 출결 문자</h3>
        <span className="p-sms-state" data-on={state.on && relay.alive ? "" : undefined}>{word}</span>
        {state.sql ? (
          <form action={smsSwitchAction}>
            <input type="hidden" name="back" value={here} />
            <input type="hidden" name="on" value={state.on ? "0" : "1"} />
            <button className="p-btn p-btn-line">{state.on ? "끄기" : "켜기"}</button>
          </form>
        ) : null}
      </div>

      {sp.sms && NOTE[sp.sms] ? <p className="p-note" role="status">{NOTE[sp.sms]}{sp.sms === "resent" && sp.n ? ` ${sp.n}통.` : ""}</p> : null}
      {sp.sms === "testfail" ? <p className="p-alert" role="alert" style={{ color: "var(--ember)" }}>시험 문자를 넣지 못했습니다 · {sp.why || "까닭 모름"}</p> : null}
      {sp.sms === "setupfail" ? <p className="p-alert" role="alert" style={{ color: "var(--ember)" }}>설치 파일을 만들지 못했습니다 · {sp.why || "까닭 모름"}</p> : null}

      <dl className="p-sms-dl">
        <dt>문안</dt>
        <dd><code>{SMS_HEAD} 김가원 학생이 18:02에 등원했습니다.</code> <code>{SMS_HEAD} 김가원 학생이 21:40에 하원했습니다.</code></dd>
        <dt>나가는 때</dt>
        <dd>오늘 누른 등원·하원만, 한 사람에게 하루 한 번씩. 결석, 지난 날, 시각 고치기는 나가지 않습니다.</dd>
        <dt>받는 분</dt>
        <dd>관리 › 원생에서 학부모 번호에 &lsquo;출결 문자&rsquo;가 켜진 분.</dd>
        {state.sql ? (
          <>
            <dt>학원 맥</dt>
            <dd className="p-sms-relay" data-alive={relay.alive ? "" : undefined}>
              <b>{relay.alive ? "연결됨" : "꺼져 있음"}</b>
              {relay.alive ? null : <> · {seen(relay.seenAt)}</>}
              {relay.ip ? <> · IP {relay.ip}</> : null}
              {relay.sender ? <> · 발신번호 {prettyPhone(relay.sender)}</> : null}
              <br />
              화면은 꺼져도 나갑니다. 잠자기, 맥북 덮개 닫기, 전원 끄기 동안에는 나가지 않고, 그사이 누른 출결은 {QUEUE_MINUTES}분 뒤 실패로 남습니다(늦은 문자 막기).
            </dd>
          </>
        ) : null}
        <dt>준비</dt>
        <dd>
          <ol className="p-sms-steps">
            <li data-done={state.sql ? "" : undefined}>문자 표 · Supabase 에서 11_출결_문자.sql</li>
            <li data-done={relay.seenAt ? "" : undefined}>
              솔라피 API 키 · 학원 맥에서 솔라피 › 개발/연동 › API Key 만들기. 허용 IP 는 &lsquo;IP 직접 입력&rsquo;에 화면의 &lsquo;현재 접속 IP&rsquo;, 권한은 문자 발송.
            </li>
            <li data-done={relay.seenAt ? "" : undefined}>
              학원 맥에 Node · nodejs.org 에서 LTS 내려받아 설치(처음 한 번)
            </li>
            <li data-done={relay.seenAt ? "" : undefined}>
              학원 맥에 중계 설치 · 아래에 키를 넣고 내려받은 뒤, 터미널에 <kbd>bash ~/Downloads/parah-sms-setup.sh</kbd>
              {state.sql ? (
                <form action="/d/attendance/relay" method="post" className="p-sms-setup" autoComplete="off">
                  <input name="solapi_key" type="text" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} placeholder="API Key" aria-label="솔라피 API Key" data-1p-ignore="" data-lpignore="true" data-form-type="other" required />
                  <input name="solapi_secret" type="text" className="p-sms-hide" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} placeholder="API Secret" aria-label="솔라피 API Secret" data-1p-ignore="" data-lpignore="true" data-form-type="other" required />
                  <input name="solapi_from" type="tel" autoComplete="off" data-1p-ignore="" data-lpignore="true" data-form-type="other" inputMode="tel" defaultValue={relay.sender ? prettyPhone(relay.sender) : ""} placeholder="발신번호" aria-label="솔라피에 등록한 발신번호" required />
                  <button className="p-btn p-btn-line">설치 파일 내려받기</button>
                </form>
              ) : null}
            </li>
            <li data-done={state.on ? "" : undefined}>시험 문자로 확인한 뒤 켜기</li>
          </ol>
        </dd>
      </dl>

      {state.sql && relay.seenAt ? (
        <form action={smsTestAction} className="p-sms-test">
          <input type="hidden" name="back" value={here} />
          <input name="to" type="tel" inputMode="tel" placeholder="010-0000-0000" aria-label="시험 문자 받을 번호" required />
          <button className="p-btn p-btn-line">시험 문자 보내기</button>
        </form>
      ) : null}

      {state.sql && log.length ? (
        <div className="p-sms-log">
          <p className="p-note">
            {day === today ? "오늘" : "이날"} 출결 문자 접수 <b>{sent}</b>통
            {waiting ? <> · 대기 <b>{waiting}</b>통</> : null}
            {failed.length ? <> · 실패 <b style={{ color: "var(--ember)" }}>{failed.length}</b>통</> : null}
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
              {day === today ? (
                <form action={smsResendAction}>
                  <input type="hidden" name="back" value={here} />
                  <button className="p-btn p-btn-line">오늘 실패한 문자 다시 보내기</button>
                </form>
              ) : null}
            </>
          ) : null}
          {log.filter((r) => r.kind === "test").slice(0, 3).map((r) => (
            <p key={r.id} className="p-note">시험 문자 {kstTime(r.at)} · {maskPhone(r.to_phone)} · {STATUS[r.status]}{r.status === "failed" && r.error ? ` · ${r.error}` : ""}</p>
          ))}
        </div>
      ) : null}
    </section>
  );
}
