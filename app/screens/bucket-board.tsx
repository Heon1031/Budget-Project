"use client";

import { useState } from "react";
import { Plus, Trash2, TriangleAlert, Check, ChevronDown, PiggyBank, Settings2, Sparkles, User, Users, Wallet } from "lucide-react";
import { adviseBuckets } from "../lib/calc/advice";
import { changeCount, diffPlan, snapshotPlan } from "../lib/calc/changes";
import { ChangesCard } from "./changes-card";
import { CommonBoard } from "./common-board";
import { BUCKET_ICON_MAP, bucketColor } from "./charts";
import { AmountInput, RateInput, SnapSlider, shortWon, won } from "./fields";
import { BUCKET_ICONS, BUCKET_TEMPLATE, newId, type Bucket, type BucketIcon, type BucketKind, type CommonAccount, type Flow, type Person } from "../lib/calc/plan";

// 처음 들어 있던 예시 항목을 그대로 두었는지(이름 · 금액이 예시와 같음).
// 바구니 금액과 담은 항목의 차이가 이보다 작으면 「딱 맞음」으로 본다(% 끝자리 오차).
const FIT_WON = 10_000;
// 바구니 안 항목 하나를 고치면 그 바구니는 「우리 숫자」로 본다 → 나머지 항목의 예시 표시도 뺀다.
const real = ({ id, name, amount }: { id: string; name: string; amount: number }) => ({ id, name, amount });

// 막대 위 · 아래 글자 자리: 양 끝에서는 안쪽으로 붙여 잘리지 않게.
const tagAt = (at: number) =>
  at > 82 ? { right: `${Math.max(0, 100 - at)}%` } : at < 18 ? { left: `${Math.max(0, at)}%` } : { left: `${at}%`, transform: "translateX(-50%)" };

// 나누기: 각자 실수령을 바구니(%)로 나누고, 바구니 안에 매달 나가는 항목을 담는다.

const KIND_LABEL: Record<BucketKind, string> = { save: "모으기", spend: "쓰기", free: "용돈" };

export function BucketBoard({
  people,
  flow,
  names,
  me,
  onPerson,
  common,
  onCommon,
}: {
  people: [Person, Person];
  flow: Flow;
  names: [string, string];
  me: 0 | 1;
  onPerson: (index: 0 | 1, patch: Partial<Person>) => void;
  common: CommonAccount;
  onCommon: (common: CommonAccount) => void;
}) {
  const [who, setWho] = useState<0 | 1>(me);
  // 남편 · 아내 · 공동(모임통장) 중 무엇을 보는지
  const [showCommon, setShowCommon] = useState(false);
  const [editing, setEditing] = useState<Bucket | null>(null);
  // 항목 목록은 접어 두고, 누른 바구니만 연다. 비율만 만질 때는 카드가 짧아 스크롤이 적다.
  const [openIds, setOpenIds] = useState<string[]>([]);
  const toggleOpen = (id: string) => setOpenIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  const person = people[who];
  const pf = flow.people[who];
  const setBuckets = (buckets: Bucket[]) => onPerson(who, { buckets });
  // 방금 비율을 만진 바구니: 매니저가 거기서 다시 빼라고 하지 않게 넘겨준다.
  const [touched, setTouched] = useState<{ who: 0 | 1; id: string } | null>(null);
  const updateBucket = (id: string, patch: Partial<Bucket>) => {
    if ("percent" in patch) setTouched({ who, id });
    setBuckets(person.buckets.map((bucket) => (bucket.id === id ? { ...bucket, ...patch } : bucket)));
  };
  const over = pf.allocatedPercent > 100.05;
  const advice = adviseBuckets(person.buckets, pf, touched?.who === who ? touched.id : undefined);
  // 기준 계획(마지막 「다 바꿨어요」)과 비교한 바꿀 일
  const confirmed = person.confirmed;
  const groups = confirmed ? diffPlan(confirmed, pf) : [];
  const pending = changeCount(groups);
  const confirmNow = () => onPerson(who, { confirmed: snapshotPlan(pf, new Date().toISOString().slice(0, 10)) });
  const revert = () => {
    if (!confirmed) return;
    setBuckets(confirmed.buckets.map((bucket) => ({
      id: bucket.id,
      name: bucket.name,
      icon: BUCKET_ICONS.includes(bucket.icon as BucketIcon) ? (bucket.icon as BucketIcon) : "sparkles",
      kind: bucket.kind,
      percent: bucket.percent,
      items: bucket.items.map((item) => ({ ...item })),
    })));
  };
  // 매니저 한마디: 지금 가장 중요한 한 가지 + 바로 맞추기.
  // 100%를 넘거나 모자랄 때만 위에 붙여 두고, 딱 맞으면 일반 줄로 내려 스크롤할 때 바구니가 더 많이 보이게 한다.
  const balanced = !over && pf.allocatedPercent >= 99.95;
  const manager = (
    <>
      <p className={`manager-tip ${advice.tone}`}>
        <Sparkles size={14} />
        <span>{advice.text}</span>
      </p>
      {advice.actions.length > 0 && (
        <div className="manager-actions">
          {advice.actions.map((action, index) => (
            <button key={action.label} className={index === 0 ? "first" : ""} onClick={() => setBuckets(action.buckets)}>{action.label}</button>
          ))}
        </div>
      )}
    </>
  );
  // 합계 막대 위에 기준 때 경계(점선): 어느 바구니가 얼마나 움직였는지 한눈에
  const barTotal = Math.max(100, pf.allocatedPercent);
  const ghostMarks = confirmed && pending > 0 && pf.net > 0
    ? pf.buckets.slice(0, -1).map((_, index) => pf.buckets.slice(0, index + 1).reduce((sum, bucket) => sum + ((confirmed.buckets.find((b) => b.id === bucket.id)?.budget ?? 0) / pf.net) * 100, 0))
    : [];

  return (
    <div className="content">
      <div className="toggle-group wide three">
        {([0, 1] as const).map((index) => (
          <button key={index} className={!showCommon && who === index ? "active" : ""} onClick={() => { setWho(index); setShowCommon(false); }}><User size={15} /> {names[index]}</button>
        ))}
        <button className={showCommon ? "active" : ""} onClick={() => setShowCommon(true)}><Users size={15} /> 공동</button>
      </div>

      {showCommon && <CommonBoard common={common} people={people} flows={flow.people} names={names} onChange={onCommon} />}
      {!showCommon && <>

      {/* 스크롤해도 위에 붙어 있는 전체 비율: 100%를 넘으면 넘은 만큼 빨갛게 */}
      <div className={`alloc-sticky ${over ? "over" : pf.allocatedPercent < 99.95 ? "under" : "done"}`} role="status" aria-live="polite">
        <div className="alloc-sticky-head">
          <b>{names[who]} 합계 {Math.round(pf.allocatedPercent)}%
            {pending > 0 && <button className="changes-chip" onClick={() => document.getElementById("changes")?.scrollIntoView({ behavior: "smooth", block: "center" })}>바꿀 일 {pending}</button>}
          </b>
          <span>
            {over
              ? <><TriangleAlert size={14} /> {Math.round(pf.allocatedPercent - 100)}% 넘음 · {shortWon(pf.net * (pf.allocatedPercent - 100) / 100)}</>
              : pf.allocatedPercent < 99.95
                ? <>{Math.round(100 - pf.allocatedPercent)}% 남음 · {shortWon(pf.unallocated)}</>
                : <><Check size={14} /> 딱 100%</>}
          </span>
        </div>
        <div className="alloc-bar" role="img" aria-label={pf.buckets.map((b) => `${b.name} ${b.percent}%`).join(", ")}>
          {pf.buckets.map((bucket, index) => (
            <span key={bucket.id} style={{ flexGrow: Math.max(0, bucket.percent), background: bucketColor(index) }} title={`${bucket.name} ${bucket.percent}%`} />
          ))}
          {pf.allocatedPercent < 100 && <span className="rest" style={{ flexGrow: 100 - pf.allocatedPercent }} />}
          {over && <i className="over-zone" style={{ left: `${(100 / pf.allocatedPercent) * 100}%` }} />}
          {ghostMarks.map((at, index) => <i key={index} className="ghost-mark" style={{ left: `${(at / barTotal) * 100}%` }} />)}
        </div>
        {!balanced && manager}
      </div>
      {balanced && manager}

      {/* 비율을 바꾸면 바로 따라 움직이는 두 숫자. 월 실수령은 작게 아래에. */}
      <section className="summary-main split-hero">
        <div>
          <span className="hero-label"><PiggyBank size={15} /> 1년 뒤 모이는 돈</span>
          <strong>{shortWon(pf.saveMonthly * 12)}</strong>
          <small>매달 {shortWon(pf.saveMonthly)}</small>
        </div>
        <div>
          <span className="hero-label"><Wallet size={15} /> 마음 편히 쓸 돈</span>
          <strong>{shortWon(pf.free)}</strong>
          <small>이번 달</small>
        </div>
        <p className="split-hero-foot">{names[who]} 월 실수령 {won(pf.net)}</p>
      </section>

      <ChangesCard confirmed={confirmed} groups={groups} onConfirm={confirmNow} onRevert={revert} />

      {pf.buckets.map((bucket, index) => {
        const Icon = BUCKET_ICON_MAP[bucket.icon];
        return (
          <section key={bucket.id} className="card bucket-card" style={{ ["--bucket-color" as string]: bucketColor(index) }}>
            <div className="bucket-head">
              <span className="bucket-icon"><Icon size={18} /></span>
              <span className="bucket-title">
                <b>{bucket.name}</b>
                <small>{KIND_LABEL[bucket.kind]}{bucket.fixed ? " · 금액 고정" : ""}</small>
              </span>
              <button className="icon-close" aria-label={`${bucket.name} 바구니 고치기`} onClick={() => setEditing(person.buckets[index])}><Settings2 size={18} /></button>
            </div>
            {/* 매달 금액을 크게: 눌러서 「딱 ○원」으로 정하면 금액 고정(비율은 자동). % 칸 · 밀대를 만지면 다시 비율로. */}
            <div className={`bucket-money ${bucket.fixed ? "fixed" : ""}`}>
              <label className="bucket-amount">
                <span>매달</span>
                <AmountInput label={`${bucket.name} 매달 금액`} decimals={1} value={bucket.budget} onChange={(fixed) => updateBucket(bucket.id, { fixed: fixed > 0 ? fixed : undefined, percent: pf.net > 0 ? Math.round((fixed / pf.net) * 1000) / 10 : 0 })} />
              </label>
              <label className="bucket-percent"><RateInput value={bucket.percent} onChange={(percent) => updateBucket(bucket.id, { percent: Math.min(100, percent), fixed: undefined })} /><b>%</b></label>
            </div>
            <SnapSlider label={`${bucket.name} 비율`} value={bucket.percent} onChange={(percent) => updateBucket(bucket.id, { percent, fixed: undefined })} />
            <button className="items-toggle" aria-expanded={openIds.includes(bucket.id)} onClick={() => toggleOpen(bucket.id)}>
              <span>항목 {bucket.items.length}개 · {shortWon(bucket.planned)} 담음</span>
              <ChevronDown size={18} />
            </button>
            {openIds.includes(bucket.id) && <div className="items-body">
            {(() => {
              // 지금 담은 돈이 실수령의 몇 %인지(막대 위), 목표 바구니 %(막대 아래 눈금)를 그래프에 바로 적는다.
              const nowPercent = pf.net > 0 ? (bucket.planned / pf.net) * 100 : 0;
              const scale = Math.max(bucket.percent, nowPercent, 1);
              const goalAt = (bucket.percent / scale) * 100;
              // %로 정한 바구니는 끝자리가 생겨(예: 49.5만) 딱 떨어지는 항목(50만)과 몇 천 원씩 어긋난다.
              // 1만 원 안쪽 차이는 「딱 맞음」으로 본다(늘 「넘침」이 뜨던 문제).
              const fit = Math.abs(bucket.left) < FIT_WON;
              const short = bucket.kind === "save" && bucket.left > 0 && !fit;
              const spill = bucket.kind !== "save" && bucket.left < 0 && !fit;
              return (
                <>
                  <div className="goal-graph" role="img" aria-label={`담은 돈 ${Math.round(nowPercent)}%, 목표 ${bucket.percent}%`}>
                    <span className="goal-tag now" style={tagAt((nowPercent / scale) * 100)}>담은 <b>{Math.round(nowPercent)}%</b></span>
                    <div className="goal-bar">
                      <span className={spill ? "over" : ""} style={{ width: `${(nowPercent / scale) * 100}%` }} />
                      <i style={{ left: `${goalAt}%` }} />
                    </div>
                    <span className="goal-tag goal" style={tagAt(goalAt)}>목표 {bucket.percent}%</span>
                  </div>
                  <p className="goal-text">
                    <b className={short ? "warn" : spill ? "bad" : "good"}>
                      {bucket.kind === "save"
                        ? short ? `+${shortWon(bucket.left)} 더 담으면 채워요` : "목표 달성"
                        : spill ? `${shortWon(-bucket.left)} 넘침` : fit && bucket.planned > 0 ? "딱 맞아요" : bucket.kind === "free" ? `쓸 돈 ${shortWon(Math.max(0, bucket.left))}` : `남음 ${shortWon(bucket.left)}`}
                    </b>
                  </p>
                </>
              );
            })()}
            <ul className="item-list">
              {bucket.items.map((item) => {
                const example = item.example === true;
                return (
                <li key={item.id} className={example ? "is-example" : ""}>
                  <input
                    className="item-name"
                    value={example ? "" : item.name}
                    placeholder={example ? item.name : "항목 이름"}
                    maxLength={40}
                    aria-label="항목 이름"
                    onChange={(event) => updateBucket(bucket.id, { items: bucket.items.map((it) => (it.id === item.id ? { id: it.id, name: event.target.value, amount: it.amount } : real(it))) })}
                  />
                  <span className="item-amount">
                    <AmountInput
                      label={`${item.name} 금액`}
                      value={item.amount}
                      example={example}
                      onChange={(amount) => updateBucket(bucket.id, { items: bucket.items.map((it) => (it.id === item.id ? { id: it.id, name: it.name, amount } : real(it))) })}
                    />
                  </span>
                  <button className="icon-ghost" aria-label={`${item.name} 지우기`} onClick={() => updateBucket(bucket.id, { items: bucket.items.filter((it) => it.id !== item.id) })}><Trash2 size={16} /></button>
                </li>
                );
              })}
            </ul>
            <button className="add-button" onClick={() => updateBucket(bucket.id, { items: [...bucket.items, { id: newId("i"), name: "", amount: 0 }] })}><Plus size={16} /> 항목</button>
            </div>}
          </section>
        );
      })}

      <div className="bucket-tools">
        <button className="add-button" onClick={() => setBuckets([...person.buckets, { id: newId("b"), name: "새 바구니", icon: "sparkles", kind: "spend", percent: 0, items: [] }])}><Plus size={16} /> 바구니 추가</button>
        <button className="text-button" onClick={() => {
          if (confirm(`${names[who]}의 바구니 비율을 50·25·15·7·3으로 맞출까요? 항목은 그대로 둬요.`)) {
            setBuckets(person.buckets.map((bucket) => {
              const template = BUCKET_TEMPLATE.find((t) => t.id === bucket.id);
              return template ? { ...bucket, percent: template.percent } : bucket;
            }));
          }
        }}>기본 비율로</button>
      </div>
      </>}

      {editing && (
        <BucketEditor
          bucket={editing}
          onSave={(next) => {
            updateBucket(next.id, next);
            setEditing(null);
          }}
          onDelete={() => {
            setBuckets(person.buckets.filter((bucket) => bucket.id !== editing.id));
            setEditing(null);
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function BucketEditor({ bucket, onSave, onDelete, onClose }: { bucket: Bucket; onSave: (bucket: Bucket) => void; onDelete: () => void; onClose: () => void }) {
  const [draft, setDraft] = useState(bucket);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section className="sheet" role="dialog" aria-label="바구니 고치기" onClick={(event) => event.stopPropagation()}>
        <h3 className="card-title">바구니 고치기</h3>
        <label className="field">
          <span>이름</span>
          <input className="plain-input" value={draft.name} maxLength={20} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
        </label>
        <div className="toggle-group wide three">
          {(["save", "spend", "free"] as BucketKind[]).map((kind) => (
            <button key={kind} className={draft.kind === kind ? "active" : ""} onClick={() => setDraft({ ...draft, kind })}>{KIND_LABEL[kind]}</button>
          ))}
        </div>
        <div className="chip-row">
          {BUCKET_ICONS.map((icon: BucketIcon) => {
            const Icon = BUCKET_ICON_MAP[icon];
            return <button key={icon} aria-label={icon} className={draft.icon === icon ? "active" : ""} onClick={() => setDraft({ ...draft, icon })}><Icon size={16} /></button>;
          })}
        </div>
        <button className="primary" disabled={!draft.name.trim()} onClick={() => onSave({ ...draft, name: draft.name.trim() })}>저장</button>
        <button className="danger" onClick={() => { if (confirm(`${bucket.name} 바구니를 지울까요? 안의 항목도 지워져요.`)) onDelete(); }}>바구니 지우기</button>
      </section>
    </div>
  );
}
