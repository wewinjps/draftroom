#!/usr/bin/env python3
"""Record the DraftRoom demo and the three screenshots used in the README.

The script drives the deployed app (or a local server) exactly as a coach would:
scout the opponent, run a full Fearless game, commit the result, show what the
lock list looks like in game 2, then read the model card and the prep sheet.

Usage:
    python3 tools/record_demo.py --base https://wewinjps.github.io/draftroom/ --out docs
"""
from __future__ import annotations

import argparse
import os
import shutil
import sys
import time

from playwright.sync_api import sync_playwright

CAPTION_JS = """
(() => {
  const bar = document.createElement('div');
  bar.id = '__cap';
  bar.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99999;' +
    'background:rgba(8,11,17,.92);color:#e8eef7;padding:14px 22px;font:600 17px/1.4 ' +
    '-apple-system,"Segoe UI",Roboto,sans-serif;border-top:1px solid #243043;' +
    'display:flex;gap:12px;align-items:center';
  bar.innerHTML = '<span style="color:#f2c14e;font-family:monospace">DraftRoom</span><span id="__capText"></span>';
  document.body.appendChild(bar);
})();
"""


def caption(page, text, hold=0.9):
    page.evaluate(
        """(t) => { const el = document.getElementById('__capText'); if (el) el.textContent = t; }""",
        text,
    )
    page.wait_for_timeout(int(hold * 1000))


def click_text(page, selector, text):
    page.locator(selector, has_text=text).first.click()


def type_champion(page, name, wait=380):
    box = page.locator("#search")
    box.click()
    box.fill("")
    box.type(name, delay=18)
    page.wait_for_timeout(120)
    page.keyboard.press("Enter")
    page.wait_for_timeout(int(wait * 0.6))
    box.fill("")            # 검색어를 비워 풀 전체가 다시 보이게
    page.wait_for_timeout(int(wait * 0.4))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="https://wewinjps.github.io/draftroom/")
    ap.add_argument("--out", default="docs")
    ap.add_argument("--video-dir", default=".demo")
    args = ap.parse_args()
    os.makedirs(args.out, exist_ok=True)
    os.makedirs(args.video_dir, exist_ok=True)

    url = args.base + ("&" if "?" in args.base else "?") + "our=Cloud9&opp=Team%20Liquid&bo=3"

    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(
            viewport={"width": 1440, "height": 900},
            record_video_dir=args.video_dir,
            record_video_size={"width": 1440, "height": 900},
        )
        page = ctx.new_page()
        page.goto(url, wait_until="networkidle")
        page.evaluate("localStorage.clear()")
        page.reload(wait_until="networkidle")
        page.evaluate(CAPTION_JS)
        page.wait_for_timeout(1200)

        # ---------- 1. title ----------
        caption(page, "DraftRoom — a Fearless-draft war room for League of Legends coaches", 2.4)
        caption(page, "738 real 2026 pro games · 290 matches · 51 teams. Every number shows its sample.", 2.2)

        # ---------- 2. scout ----------
        page.click("text=Opponent scout")
        page.wait_for_timeout(900)
        caption(page, "Scout first: who we play, and what they ban", 2.4)
        page.screenshot(path=os.path.join(args.out, "scouting.png"))
        page.wait_for_timeout(600)
        page.mouse.wheel(0, 520)
        page.wait_for_timeout(1600)
        caption(page, "Bans they spend, and what opponents ban away from them", 2.2)
        page.mouse.wheel(0, 560)
        page.wait_for_timeout(1800)
        caption(page, "Game 1 picks vs game 3+ — what Fearless takes off their list", 2.4)
        page.mouse.wheel(0, 620)
        page.wait_for_timeout(1800)
        caption(page, "Head-to-head, then a talk track where every line cites its sample", 2.4)
        page.mouse.wheel(0, 620)
        page.wait_for_timeout(1500)

        # ---------- 3. draft ----------
        page.click("text=Draft board")
        page.wait_for_timeout(800)
        caption(page, "Draft board — the real pro order: bans ABABAB · picks ABBAAB · bans BABA · picks BAAB", 2.6)
        page.screenshot(path=os.path.join(args.out, "draft.png"))

        # our bans / their bans / picks in order
        for champ in ["Nocturne", "Orianna"]:
            type_champion(page, champ)
        caption(page, "Champions are annotated with how this opponent uses them", 1.6)
        for champ in ["Cassiopeia", "Vi"]:
            type_champion(page, champ)
        caption(page, "Pick phase begins — blue side first", 1.4)
        for champ in ["Jarvan IV", "Rumble", "Ryze"]:
            type_champion(page, champ, wait=520)
        caption(page, "Each pick updates the role-slot strength on the right", 1.8)
        for champ in ["Ezreal", "Rakan", "Gnar"]:
            type_champion(page, champ, wait=520)
        for champ in ["Nautilus", "K'Sante"]:
            type_champion(page, champ, wait=520)
        caption(page, "Bans 4–5 close the draft", 1.6)
        for champ in ["Lee Sin", "Varus"]:
            type_champion(page, champ, wait=520)
        for champ in ["Ashe", "Bard", "Sion", "Akali", "Sylas", "Lulu"]:
            type_champion(page, champ, wait=520)

        # 안전장치: 드래프트가 끝나지 않았으면 남은 칸을 풀에서 채운다
        for _ in range(6):
            if page.locator("#turnBanner [data-win]").count() or page.locator(".slot.active").count() == 0:
                break
            first = page.locator(".champ:not(.locked):not(.taken)").first
            if first.count() == 0:
                break
            first.click()
            page.wait_for_timeout(320)

        page.wait_for_timeout(700)
        caption(page, "Projection is a team-strength baseline — draft features are shown as edges, not odds", 2.8)
        page.wait_for_timeout(600)

        # commit game 1
        page.click("#finishGame")
        page.wait_for_timeout(500)
        caption(page, "Commit the result — the series moves to game 2", 1.6)
        page.locator("[data-win='us']").first.click()
        page.wait_for_timeout(1400)

        # ---------- 4. game 2 fearless ----------
        caption(page, "Game 2 starts with 10 champions already locked, for both teams", 2.6)
        page.wait_for_timeout(600)
        type_champion(page, "Orianna")
        type_champion(page, "Cassiopeia")
        caption(page, "The pool panel greys out everything Fearless removed", 2.4)
        page.wait_for_timeout(400)

        # ---------- 5. pool & model ----------
        page.click("text=Pool & model")
        page.wait_for_timeout(1000)
        caption(page, "Measured, not modelled: game 3 begins with ~30 champions locked, game 5 with ~50", 2.8)
        page.mouse.wheel(0, 420)
        page.wait_for_timeout(1200)
        caption(page, "The model card prints its cross-validated numbers — and what the draft data cannot predict", 3.0)
        page.mouse.wheel(0, 420)
        page.wait_for_timeout(1200)

        # ---------- 6. prep ----------
        page.click("text=Prep sheet")
        page.wait_for_timeout(1000)
        caption(page, "Finally, the one-page brief a coach takes into the room", 2.6)
        page.screenshot(path=os.path.join(args.out, "prep.png"))
        page.wait_for_timeout(1400)
        page.mouse.wheel(0, 520)
        page.wait_for_timeout(1400)
        caption(page, "DraftRoom — wewinjps.github.io/draftroom", 2.0)

        video_path = page.video.path()
        ctx.close()
        browser.close()

    target = os.path.join(args.video_dir, "draftroom-demo.webm")
    if os.path.exists(target):
        os.remove(target)
    shutil.move(video_path, target)
    print("video:", target)
    print("screenshots:", args.out)


if __name__ == "__main__":
    sys.exit(main())
