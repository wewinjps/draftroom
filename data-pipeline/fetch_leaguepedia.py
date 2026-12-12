#!/usr/bin/env python3
"""Leaguepedia(Cargo API) → DraftRoom 픽/밴 데이터 수집기.

수집 범위 (2026 시즌):
  · 2026 LCS 전 경기 (Cloud9이 속한 리그 — 상대팀 분석 표본)
  · Cloud9의 2026 국제대회 경기
  · 2026 LCK/LEC/LPL 주요 경기는 표본을 넓히기 위해 리그 단위로 추가

API 예절: 요청 사이 10초 이상 간격, 429(ratelimited)면 지수 백오프로 재시도.
저장: data/matches_2026.json
"""
import json, os, sys, time, urllib.parse, urllib.request

API = "https://lol.fandom.com/api.php"
UA = "DraftRoom-Hackathon/1.0 (Cloud9 x JetBrains entry; wewinjps@gmail.com)"
OUT = os.path.join(os.path.dirname(__file__), "..", "data", "matches_2026.json")

PICKBAN_FIELDS = ",".join(
    ["PicksAndBansS7.OverviewPage=overview", "PicksAndBansS7.Team1=t1", "PicksAndBansS7.Team2=t2",
     "PicksAndBansS7.Winner=winner", "PicksAndBansS7.N_GameInMatch=gim",
     "PicksAndBansS7.GameId=game_id", "PicksAndBansS7.MatchId=match_id", "PicksAndBansS7.Tab=tab"]
    + [f"PicksAndBansS7.Team1Pick{i}=t1p{i}" for i in range(1, 6)]
    + [f"PicksAndBansS7.Team2Pick{i}=t2p{i}" for i in range(1, 6)]
    + [f"PicksAndBansS7.Team1Ban{i}=t1b{i}" for i in range(1, 6)]
    + [f"PicksAndBansS7.Team2Ban{i}=t2b{i}" for i in range(1, 6)]
    + [f"PicksAndBansS7.Team1Role{i}=t1r{i}" for i in range(1, 6)]
    + [f"PicksAndBansS7.Team2Role{i}=t2r{i}" for i in range(1, 6)])

GAME_FIELDS = ",".join(["ScoreboardGames.GameId=game_id", "ScoreboardGames.DateTime_UTC=utc",
                        "ScoreboardGames.Patch=patch", "ScoreboardGames.Gamelength_Number=gamelength",
                        "ScoreboardGames.Tournament=tournament", "ScoreboardGames.MatchId=match_id"])

_last = [0.0]


def _wait(min_gap=10.0):
    dt = time.time() - _last[0]
    if dt < min_gap:
        time.sleep(min_gap - dt)
    _last[0] = time.time()


def call(tables, fields, where, limit=500, offset=0, tries=8):
    for i in range(tries):
        _wait()
        p = dict(action="cargoquery", format="json", tables=tables, fields=fields,
                 where=where, limit=str(limit), offset=str(offset))
        url = API + "?" + urllib.parse.urlencode(p)
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=50) as r:
                doc = json.load(r)
        except Exception as e:  # noqa: BLE001
            print(f"    ! {e} — 재시도 {i+1}", flush=True)
            time.sleep(10 * (i + 1))
            continue
        if "error" in doc:
            code = doc["error"].get("code")
            print(f"    ! {code} — 대기 {20*(i+1)}s", flush=True)
            time.sleep(20 * (i + 1))
            continue
        return [c["title"] for c in doc.get("cargoquery", [])]
    raise SystemExit("Leaguepedia 요청 실패(재시도 초과)")


def all_rows(where, label, fields=PICKBAN_FIELDS, tables="PicksAndBansS7", limit=500, max_pages=6):
    rows, off = [], 0
    for _ in range(max_pages):
        chunk = call(tables, fields, where, limit=limit, offset=off)
        rows += chunk
        print(f"  {label}: {len(rows)}행", flush=True)
        if len(chunk) < limit:
            break
        off += limit
    return rows


def main():
    scopes = [
        ("2026 LCS", "OverviewPage LIKE '2026 LCS%'"),
        ("2026 LCK", "OverviewPage LIKE '2026 LCK%'"),
        ("2026 LEC", "OverviewPage LIKE '2026 LEC%'"),
        ("Cloud9", "Team1='Cloud9' OR Team2='Cloud9'"),
    ]
    games = {}
    for label, where in scopes:
        print(f"[{label}]")
        for r in all_rows(where, label):
            key = r.get("game_id") or f"{r.get('overview')}|{r.get('match_id')}|{r.get('gim')}"
            r["scope"] = label
            games[key] = r

    # 승패·날짜·패치 정보 보강 (ScoreboardGames)
    ids = [g for g in games if g and "_" in g][:1200]
    meta = {}
    for i in range(0, len(ids), 40):
        chunk = ids[i:i + 40]
        where = "GameId IN (" + ",".join("'" + x.replace("'", "\\'") + "'" for x in chunk) + ")"
        for r in call("ScoreboardGames", GAME_FIELDS, where, limit=500):
            meta[r["game_id"]] = r
        print(f"  메타 {len(meta)}/{len(ids)}", flush=True)

    out = []
    for key, g in games.items():
        m = meta.get(key, {})
        g.update({k: m.get(k) for k in ("utc", "patch", "gamelength", "tournament") if m.get(k)})
        out.append(g)
    out.sort(key=lambda r: (r.get("utc") or "", r.get("match_id") or "", int(r.get("gim") or 0)))
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump({"source": "Leaguepedia Cargo API · PicksAndBansS7 + ScoreboardGames",
                   "license": "Leaguepedia data is available under CC BY-SA 3.0; attribution in NOTICE.md",
                   "scope": "2026 LCS · LCK · LEC + Cloud9 international games",
                   "fetched_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                   "count": len(out), "games": out}, f, ensure_ascii=False, indent=1)
    print(f"저장: {OUT} · {len(out)}게임 · 메타 {len(meta)}건")


if __name__ == "__main__":
    main()
