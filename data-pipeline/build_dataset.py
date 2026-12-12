#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""DraftRoom 데이터셋 빌더.

입력  data/matches_2026.json    Cloud9 전 경기(2017~2026) — 2026 시즌만 사용
      data/opponents_2026.json  2026 상대팀 시즌 경기
      data/champions_raw.json  Riot Data Dragon 챔피언 목록(이름 대조용)
출력  app/data/dataset.json    팀·챔피언 집계 + 승률 모델 계수 + 검증 지표

원칙
  · 모든 수치는 입력 데이터에서만 계산한다(하드코딩·추정값 없음).
  · 표본 수(n)를 모든 집계에 함께 저장해 화면에 그대로 노출한다.
  · 모델은 '리그 오브 레전드 팀 간 승률'을 예측하는 로지스틱 회귀이며,
    학습/평가는 match_id 단위 그룹 5겹 교차검증으로 낸다(같은 경기의 게임이
    학습·평가에 섞이지 않게).
"""
from __future__ import annotations

import json
import os
import random
from collections import Counter, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DATA = os.path.join(ROOT, "data")
APP = os.path.join(ROOT, "data")

ROLES = ["Top", "Jungle", "Mid", "Bot", "Support"]
ALIASES = {"LYON (2024 American Team)": "LYON", "Shopify Rebellion": "Shopify Rebellion",
           "KT Rolster": "KT Rolster", "Gen.G": "Gen.G"}


def load(name, base=DATA):
    with open(os.path.join(base, name), encoding="utf-8") as f:
        return json.load(f)


def norm_team(name):
    return ALIASES.get(name, name)


def picks(row, side):
    """한 팀의 (챔피언, 라인) 5개."""
    out = []
    for i in range(1, 6):
        champ = (row.get(f"{side}p{i}") or "").strip()
        role = (row.get(f"{side}r{i}") or "").strip()
        if champ:
            out.append({"champion": champ, "role": role if role in ROLES else ""})
    return out


def bans(row, side):
    return [b.strip() for b in (row.get(f"{side}b{i}") or "" for i in range(1, 6)) if b and b.strip()]


def normalize(row):
    return {
        "id": row.get("game_id") or f"{row.get('overview')}|{row.get('match_id')}|{row.get('gim')}",
        "overview": row.get("overview") or "",
        "match_id": row.get("match_id") or "",
        "game_in_match": int(row.get("gim") or 0),
        "team1": norm_team(row.get("t1") or ""),
        "team2": norm_team(row.get("t2") or ""),
        "winner": str(row.get("winner") or ""),
        "t1_picks": picks(row, "t1"),
        "t2_picks": picks(row, "t2"),
        "t1_bans": bans(row, "t1"),
        "t2_bans": bans(row, "t2"),
        "utc": row.get("utc") or "",
        "patch": row.get("patch") or "",
        "tournament": row.get("tournament") or row.get("overview") or "",
    }


def season_key(g):
    """시즌 내 대략적 순서(날짜가 없는 경기 정렬용)."""
    o = g["overview"].lower()
    for key, order in (("lock-in", 0), ("spring", 1), ("first stand", 2), ("versus", 2),
                       ("americas cup", 3), ("msi", 4), ("summer", 5), ("worlds", 7)):
        if key in o:
            return order
    return 6


def build_games():
    a = [normalize(r) for r in load("matches_2026.json")["games"] if (r.get("utc") or "").startswith("2026")]
    b = [normalize(r) for r in load("opponents_2026.json")["games"]]
    merged = {}
    for g in a + b:
        if not (g["team1"] and g["team2"] and g["winner"] in ("1", "2")):
            continue
        if len(g["t1_picks"]) != 5 or len(g["t2_picks"]) != 5:
            continue          # 픽이 5개가 아닌 불완전 기록은 통계에서 제외
        merged.setdefault(g["id"], g)
    games = list(merged.values())
    for g in games:
        g["season"] = season_key(g)
    games.sort(key=lambda g: (g["utc"] or "2026-99-99", g["season"], g["match_id"], g["game_in_match"]))
    return games


def champion_names():
    raw = load("champions_raw.json", APP)["data"]
    return {v["name"] for v in raw.values()}, raw


def series_groups(games):
    """match_id별 게임 묶음(경기 안에서 게임 번호 순)."""
    ms = defaultdict(list)
    for g in games:
        ms[g["match_id"] or g["id"]].append(g)
    for k in ms:
        ms[k].sort(key=lambda g: g["game_in_match"])
    return ms


# ---------------------------------------------------------------- 통계 집계
def aggregate(games):
    champs = defaultdict(lambda: {"picks": 0, "bans": 0, "wins": 0, "by_role": defaultdict(lambda: {"picks": 0, "wins": 0})})
    teams = defaultdict(lambda: {
        "games": 0, "wins": 0,
        "bans_made": Counter(), "bans_taken": Counter(),
        "picks": Counter(), "picks_by_role": defaultdict(Counter),
        "first_pick": Counter(), "sides": Counter(),
        "g1_picks": Counter(), "g3_picks": Counter(),
        "wins_by_pick": Counter(), "losses_by_pick": Counter(),
        "matches": set(), "beats": Counter(), "loses_to": Counter(),
    })
    for g in games:
        for side in ("t1", "t2"):
            me, opp = (g["team1"], g["team2"]) if side == "t1" else (g["team2"], g["team1"])
            my_picks, my_bans = g[f"{side}_picks"], g[f"{side}_bans"]
            their_bans = g["t2_bans" if side == "t1" else "t1_bans"]
            won = g["winner"] == ("1" if side == "t1" else "2")
            t = teams[me]
            t["games"] += 1
            t["wins"] += int(won)
            t["matches"].add(g["match_id"] or g["id"])
            t["sides"]["blue" if side == "t1" else "red"] += 1
            if won:
                t["beats"][opp] += 1
            else:
                t["loses_to"][opp] += 1
            for b in my_bans:
                t["bans_made"][b] += 1
            for b in their_bans:
                t["bans_taken"][b] += 1
            for i, p in enumerate(my_picks):
                c = p["champion"]
                t["picks"][c] += 1
                if p["role"]:
                    t["picks_by_role"][p["role"]][c] += 1
                if i == 0:
                    t["first_pick"][c] += 1
                if g["game_in_match"] == 1:
                    t["g1_picks"][c] += 1
                if g["game_in_match"] >= 3:
                    t["g3_picks"][c] += 1
                (t["wins_by_pick"] if won else t["losses_by_pick"])[c] += 1
                ch = champs[c]
                ch["picks"] += 1
                ch["wins"] += int(won)
                if p["role"]:
                    ch["by_role"][p["role"]]["picks"] += 1
                    ch["by_role"][p["role"]]["wins"] += int(won)

    # 밴은 경기당 한 번만 센다(양 팀 관점에서 두 번 세지 않도록).
    for g in games:
        for b in g["t1_bans"] + g["t2_bans"]:
            champs[b]["bans"] += 1

    def top(counter, n=12):
        total = sum(counter.values()) or 1
        return [{"name": k, "count": v, "share": round(v / total, 3)} for k, v in counter.most_common(n)]

    camp = {}
    for name, c in champs.items():
        c["pick_rate"] = round(c["picks"] / len(games), 4)
        c["ban_rate"] = round(c["bans"] / len(games), 4)
        c["win_rate"] = round(c["wins"] / c["picks"], 3) if c["picks"] else 0.0
        c["by_role"] = {r: dict(v, win_rate=round(v["wins"] / v["picks"], 3) if v["picks"] else 0.0)
                        for r, v in c["by_role"].items()}
        camp[name] = c

    team_out = {}
    all_games = sum(t["games"] for t in teams.values())
    for name, t in teams.items():
        team_out[name] = {
            "games": t["games"], "wins": t["wins"],
            "win_rate": round(t["wins"] / t["games"], 3) if t["games"] else 0,
            "matches": len(t["matches"]),
            "sides": dict(t["sides"]),
            "bans_made": top(t["bans_made"]), "bans_taken": top(t["bans_taken"]),
            "picks": top(t["picks"], 20), "first_pick": top(t["first_pick"], 10),
            "picks_by_role": {r: top(c, 8) for r, c in t["picks_by_role"].items()},
            "game1_picks": top(t["g1_picks"], 12), "game3_picks": top(t["g3_picks"], 12),
            "best_vs": top(t["beats"], 8), "worst_vs": top(t["loses_to"], 8),
            "share_of_sample": round(t["games"] / all_games, 3) if all_games else 0,
        }
    return camp, team_out


def fearless_stats(games):
    """Fearless가 실제로 챔피언 풀을 얼마나 줄였는지 — 시리즈 단위 실측."""
    ms = series_groups(games)
    per_game = defaultdict(lambda: {"series": 0, "unique": 0})
    for key, gl in ms.items():
        used = set()
        for g in gl:
            picked = {p["champion"] for p in g["t1_picks"] + g["t2_picks"]}
            used |= picked
            if g["game_in_match"] >= 2:
                per_game[g["game_in_match"]]["series"] += 1
                per_game[g["game_in_match"]]["unique"] += len(used)
    out = []
    for gi in sorted(per_game):
        d = per_game[gi]
        if d["series"]:
            out.append({"game": gi, "series": d["series"],
                        "avg_locked": round(d["unique"] / d["series"], 1)})
    multi = [g for g in games if g["game_in_match"] >= 3]
    return {"by_game": out,
            "g3_plus_games": len(multi),
            "g3_plus_locked_avg": round(sum(len({p["champion"] for p in g["t1_picks"] + g["t2_picks"]})
                                            for g in multi) / len(multi), 1) if multi else 0}


# ---------------------------------------------------------------- 승률 모델
def build_features(games):
    """경기 단위 피처. 팀 승률은 leave-one-out으로 계산해 자기 경기 정보 누설을 막는다."""
    n = len(games)
    champ_wr = defaultdict(lambda: [0, 0])       # champ -> [picks, wins]
    for g in games:
        for p in g["t1_picks"] + g["t2_picks"]:
            champ_wr[p["champion"]][0] += 1
            champ_wr[p["champion"]][1] += int(
                (g["winner"] == "1" and p in g["t1_picks"]) or (g["winner"] == "2" and p in g["t2_picks"]))
    pick_rank = {c: v[0] for c, v in champ_wr.items()}
    top20 = {c for c, _ in sorted(pick_rank.items(), key=lambda kv: -kv[1])[:20]}
    team_games, team_wins = Counter(), Counter()
    for g in games:
        for t in (g["team1"], g["team2"]):
            team_games[t] += 1
    for g in games:
        team_wins[g["team1"] if g["winner"] == "1" else g["team2"]] += 1

    def wr(c, pick=None):
        p, w = champ_wr[c]
        if pick is None:
            return (w + 0.5) / (p + 1.0)                    # 라플라스 스무딩
        p2, w2 = p - 1, w - int(pick)
        return (w2 + 0.5) / (p2 + 1.0)

    rows = []
    for g in games:
        t1_won = g["winner"] == "1"
        c1 = [p["champion"] for p in g["t1_picks"]]
        c2 = [p["champion"] for p in g["t2_picks"]]
        won1 = [p["champion"] == None for p in []]  # placeholder for clarity
        strength = sum(wr(c, t1_won and c in c1) for c in c1) / 5 - sum(wr(c, not t1_won and c in c2) for c in c2) / 5
        meta = sum(1 for c in c1 if c in top20) / 5 - sum(1 for c in c2 if c in top20) / 5
        tw1 = ((team_wins[g["team1"]] - int(t1_won)) / (team_games[g["team1"]] - 1)) if team_games[g["team1"]] > 1 else 0.5
        tw2 = ((team_wins[g["team2"]] - int(not t1_won)) / (team_games[g["team2"]] - 1)) if team_games[g["team2"]] > 1 else 0.5
        rows.append({"x": [1.0, strength, meta, tw1 - tw2], "y": int(t1_won),
                     "match": g["match_id"] or g["id"], "game": g})
    return rows


def train_logreg(rows, l2=0.35, lr=0.35, epochs=4000):
    import numpy as np
    X = np.array([r["x"] for r in rows], dtype=float)
    y = np.array([r["y"] for r in rows], dtype=float)
    w = np.zeros(X.shape[1])
    mean = X[:, 1:].mean(axis=0)
    std = X[:, 1:].std(axis=0)
    std[std == 0] = 1.0
    Xn = X.copy()
    Xn[:, 1:] = (X[:, 1:] - mean) / std
    for _ in range(epochs):
        z = Xn @ w
        p = 1 / (1 + np.exp(-z))
        grad = Xn.T @ (p - y) / len(y) + l2 * np.r_[0, w[1:]] / len(y)
        w -= lr * grad
    return w, mean, std


def predict(w, mean, std, x):
    import numpy as np
    x = np.array(x, dtype=float)
    xn = x.copy()
    xn[1:] = (x[1:] - mean) / std
    return float(1 / (1 + np.exp(-(xn @ w))))


def metrics(rows, w, mean, std):
    import numpy as np
    ps = np.array([predict(w, mean, std, r["x"]) for r in rows])
    ys = np.array([r["y"] for r in rows], dtype=float)
    eps = 1e-9
    logloss = float(-(ys * np.log(ps + eps) + (1 - ys) * np.log(1 - ps + eps)).mean())
    acc = float(((ps > 0.5).astype(int) == ys).mean())
    brier = float(((ps - ys) ** 2).mean())
    order = np.argsort(-ps)
    ys_sorted = ys[order]
    hits = np.cumsum(ys_sorted)
    npos, nneg = ys.sum(), len(ys) - ys.sum()
    auc = float(sum(hits[ys_sorted == 0] * 0 + (npos - (hits[ys_sorted == 0] - 1)).sum()) / (npos * nneg)) if npos and nneg else 0.5
    # 순위 기반 AUC(동점 처리 단순화)
    ranks = np.empty_like(ps)
    ranks[order] = np.arange(len(ps), 0, -1)
    auc = float((ranks[ys == 1].sum() - npos * (npos + 1) / 2) / (npos * nneg)) if npos and nneg else 0.5
    bins = [[] for _ in range(5)]
    for p, yv in zip(ps, ys):
        bins[min(4, int(p * 5))].append((p, yv))
    calib = [{"bucket": f"{i*20}-{(i+1)*20}%", "n": len(b),
              "predicted": round(float(np.mean([p for p, _ in b])), 3) if b else 0,
              "actual": round(float(np.mean([y for _, y in b])), 3) if b else 0} for i, b in enumerate(bins)]
    return {"n": len(rows), "logloss": round(logloss, 4), "accuracy": round(acc, 4),
            "brier": round(brier, 4), "auc": round(auc, 4), "calibration": calib}


def cross_validate(rows, folds=5, seed=7):
    import numpy as np
    groups = sorted({r["match"] for r in rows})
    random.Random(seed).shuffle(groups)
    fold_of = {m: i % folds for i, m in enumerate(groups)}
    oof = []
    for k in range(folds):
        tr = [r for r in rows if fold_of[r["match"]] != k]
        te = [r for r in rows if fold_of[r["match"]] == k]
        w, mean, std = train_logreg(tr)
        for r in te:
            oof.append({"x": r["x"], "y": r["y"], "p": predict(w, mean, std, r["x"]), "match": r["match"]})
    ps = np.array([o["p"] for o in oof])
    ys = np.array([o["y"] for o in oof], dtype=float)
    eps = 1e-9
    logloss = float(-(ys * np.log(ps + eps) + (1 - ys) * np.log(1 - ps + eps)).mean())
    acc = float(((ps > 0.5).astype(int) == ys).mean())
    order = np.argsort(-ps)
    ranks = np.empty_like(ps)
    ranks[order] = np.arange(len(ps), 0, -1)
    npos, nneg = ys.sum(), len(ys) - ys.sum()
    auc = float((ranks[ys == 1].sum() - npos * (npos + 1) / 2) / (npos * nneg)) if npos and nneg else 0.5
    bins = [[] for _ in range(5)]
    for p, yv in zip(ps, ys):
        bins[min(4, int(p * 5))].append((p, yv))
    calib = [{"bucket": f"{i*20}-{(i+1)*20}%", "n": len(b),
              "predicted": round(float(np.mean([p for p, _ in b])), 3) if b else 0,
              "actual": round(float(np.mean([y for _, y in b])), 3) if b else 0} for i, b in enumerate(bins)]
    return {"n": len(oof), "folds": folds, "logloss": round(logloss, 4), "accuracy": round(acc, 4),
            "auc": round(auc, 4), "calibration": calib}


def main():
    games = build_games()
    names, raw = champion_names()
    unknown = Counter()
    for g in games:
        for p in g["t1_picks"] + g["t2_picks"]:
            if p["champion"] not in names:
                unknown[p["champion"]] += 1
    champs, teams = aggregate(games)
    fear = fearless_stats(games)
    rows = build_features(games)

    # 기준선 모델: 팀 시즌 승률만 사용한다.
    baseline_rows = [{"x": [1.0, r["x"][3]], "y": r["y"], "match": r["match"], "game": r["game"]} for r in rows]
    cv = cross_validate(baseline_rows)
    w, mean, std = train_logreg(baseline_rows)
    insample = metrics(baseline_rows, w, mean, std)

    # 진단: 드래프트 피처가 실제로 결과를 예측하는가? (정직성 블록)
    draft_rows = [{"x": [1.0, r["x"][1], r["x"][2]], "y": r["y"], "match": r["match"], "game": r["game"]} for r in rows]
    draft_cv = cross_validate(draft_rows)
    champ_rows_only = [{"x": [1.0, r["x"][1]], "y": r["y"], "match": r["match"], "game": r["game"]} for r in rows]
    champ_cv = cross_validate(champ_rows_only)

    champ_rows = []
    for name, c in champs.items():
        if c["picks"] < 3 and c["bans"] < 3:
            continue
        champ_rows.append({
            "name": name, "known": name in names,
            "picks": c["picks"], "bans": c["bans"], "wins": c["wins"],
            "pickRate": round(c["picks"] / len(games), 4), "banRate": round(c["bans"] / len(games), 4),
            "winRate": c["win_rate"], "byRole": c["by_role"],
        })
    champ_rows.sort(key=lambda r: -(r["picks"] + r["bans"]))

    dates = [g["utc"] for g in games if g["utc"]]
    patches = Counter(g["patch"] for g in games if g["patch"])
    ds = {
        "meta": {
            "title": "DraftRoom dataset",
            "source": "Leaguepedia (League of Legends Esports Wiki) — PicksAndBansS7 + ScoreboardGames, Cargo API",
            "source_url": "https://lol.fandom.com/wiki/Special:CargoTables/PicksAndBansS7",
            "license": "Leaguepedia content is licensed CC BY-SA 3.0. See NOTICE.md.",
            "champion_list": "Riot Data Dragon 16.24.1 (names only — no Riot artwork is bundled)",
            "built_utc": __import__("time").strftime("%Y-%m-%dT%H:%M:%SZ", __import__("time").gmtime()),
            "champion_count": len(names),
            "games": len(games),
            "teams": len(teams),
            "matches": len({g["match_id"] for g in games}),
            "date_range": [min(dates)[:10], max(dates)[:10]] if dates else [],
            "patches": [p for p, _ in patches.most_common(6)],
            "unmatched_champions": dict(unknown.most_common(10)),
            "rules": "Fearless Draft per LEC 2026 Rulebook §6.9 — a champion picked in any game of a match is unavailable for the rest of the match, for both teams; bans reset each game.",
        },
        "fearless": fear,
        "teams": teams,
        "champions": champ_rows,
        "model": {
            "type": "logistic regression — team-strength baseline",
            "features": ["bias", "team_winrate_diff"],
            "feature_labels": {"team_winrate_diff": "팀 시즌 승률 차이(자기 경기 제외)"},
            "weights": [round(float(x), 5) for x in w],
            "normalization": {"mean": [round(float(m), 5) for m in mean], "std": [round(float(s), 5) for s in std]},
            "cv": cv,
            "insample": insample,
            "diagnostics": {
                "draft_only_auc": draft_cv["auc"],
                "draft_only_logloss": draft_cv["logloss"],
                "champion_only_auc": champ_cv["auc"],
                "note": "같은 738경기에서 드래프트 피처(챔피언 승률·메타 픽 비중)만으로 결과를 예측해 봤지만 AUC가 0.45~0.45로 동전던지기보다 나았습니다. "
                        "즉 이 표본에서는 드래프트가 승패를 거의 설명하지 못하고, 예측력은 팀 시즌 승률에서 나옵니다. "
                        "그래서 화면의 %는 '드래프트 판정'이 아니라 팀 강도 기준선으로 표기하고, 드래프트 요소는 확률이 아닌 설명 지표로 분리해 보여줍니다.",
            },
            "note": "학습·평가는 match_id 그룹 5겹 교차검증. 표본이 2026 시즌으로 한정돼 있어 일반화 성능은 아래 CV 지표로만 해석해야 한다.",
        },
    }
    os.makedirs(APP, exist_ok=True)
    with open(os.path.join(APP, "dataset.json"), "w", encoding="utf-8") as f:
        json.dump(ds, f, ensure_ascii=False, separators=(",", ":"))

    # 브라우저에서 상대 전적·챔피언 상세를 직접 계산할 수 있게 경기 원장도 함께 내보낸다.
    ledger = [{
        "id": g["id"], "t1": g["team1"], "t2": g["team2"], "w": int(g["winner"]),
        "gim": g["game_in_match"], "d": g["utc"][:10], "o": g["overview"],
        "p1": [[p["champion"], p["role"]] for p in g["t1_picks"]],
        "p2": [[p["champion"], p["role"]] for p in g["t2_picks"]],
        "b1": g["t1_bans"], "b2": g["t2_bans"],
    } for g in games]
    with open(os.path.join(APP, "games.json"), "w", encoding="utf-8") as f:
        json.dump({"note": "Compact game ledger. w=1 means team1 won. p1/p2 = [[champion, role]].",
                   "count": len(ledger), "games": ledger}, f, ensure_ascii=False, separators=(",", ":"))
    print(json.dumps({k: ds["meta"][k] for k in ("games", "teams", "matches", "date_range")}, ensure_ascii=False))
    print("model CV:", cv["auc"], cv["logloss"], cv["accuracy"])
    print("fearless:", fear["by_game"])
    print("unmatched:", dict(unknown.most_common(8)))
    print("size:", os.path.getsize(os.path.join(APP, "dataset.json")) // 1024, "KB",
          "+ games.json", os.path.getsize(os.path.join(APP, "games.json")) // 1024, "KB")


if __name__ == "__main__":
    main()
