#!/usr/bin/env python3
"""2026 상대팀 시즌 데이터 수집 — Cloud9의 2026 상대팀 전원, 2026 경기 픽/밴."""
import json, os, time, urllib.parse, urllib.request

API = "https://lol.fandom.com/api.php"
UA = "DraftRoom-Hackathon/1.0 (Cloud9 x JetBrains entry; wewinjps@gmail.com)"
BASE = os.path.join(os.path.dirname(__file__), "..", "data")
SRC = os.path.join(BASE, "matches_2026.json")
OUT = os.path.join(BASE, "opponents_2026.json")

F = ",".join(["PicksAndBansS7.OverviewPage=overview", "PicksAndBansS7.Team1=t1", "PicksAndBansS7.Team2=t2",
              "PicksAndBansS7.Winner=winner", "PicksAndBansS7.N_GameInMatch=gim", "PicksAndBansS7.GameId=game_id",
              "PicksAndBansS7.MatchId=match_id"]
             + [f"PicksAndBansS7.Team1Pick{i}=t1p{i}" for i in range(1, 6)]
             + [f"PicksAndBansS7.Team2Pick{i}=t2p{i}" for i in range(1, 6)]
             + [f"PicksAndBansS7.Team1Ban{i}=t1b{i}" for i in range(1, 6)]
             + [f"PicksAndBansS7.Team2Ban{i}=t2b{i}" for i in range(1, 6)]
             + [f"PicksAndBansS7.Team1Role{i}=t1r{i}" for i in range(1, 6)]
             + [f"PicksAndBansS7.Team2Role{i}=t2r{i}" for i in range(1, 6)])

_last = [0.0]


def call(where, offset=0, limit=500, tries=8):
    for i in range(tries):
        gap = time.time() - _last[0]
        if gap < 10:
            time.sleep(10 - gap)
        _last[0] = time.time()
        url = API + "?" + urllib.parse.urlencode(dict(action="cargoquery", format="json", tables="PicksAndBansS7",
                                                      fields=F, where=where, limit=str(limit), offset=str(offset)))
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=50) as r:
                doc = json.load(r)
        except Exception as e:  # noqa: BLE001
            print("   !", e, flush=True); time.sleep(10 * (i + 1)); continue
        if "error" in doc:
            print("   !", doc["error"].get("code"), flush=True); time.sleep(20 * (i + 1)); continue
        return [c["title"] for c in doc.get("cargoquery", [])]
    raise SystemExit("요청 실패")


def main():
    src = json.load(open(SRC, encoding="utf-8"))["games"]
    opps = sorted({(g["t2"] if g["t1"] == "Cloud9" else g["t1"]) for g in src
                   if (g.get("utc") or "").startswith("2026") and g.get("t1") and g.get("t2")})
    print(f"2026 상대팀 {len(opps)}곳: {opps}", flush=True)
    out = {}
    for team in opps:
        where = f"(Team1='{team}' OR Team2='{team}') AND OverviewPage LIKE '%2026%'"
        rows, off = [], 0
        while True:
            chunk = call(where, offset=off)
            rows += chunk
            if len(chunk) < 500:
                break
            off += 500
        for r in rows:
            out[r.get("game_id") or f"{r['overview']}|{r['match_id']}|{r.get('gim')}"] = r
        print(f"  {team}: {len(rows)}게임 (누적 {len(out)})", flush=True)
    json.dump({"source": "Leaguepedia Cargo API · PicksAndBansS7 (2026)",
               "count": len(out), "teams": opps, "games": list(out.values())},
              open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("저장:", OUT, len(out))


if __name__ == "__main__":
    main()
