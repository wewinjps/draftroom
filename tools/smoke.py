#!/usr/bin/env python3
"""Headless smoke test for the deployed app: walks every view and a full series,
fails if the page throws, and prints the numbers the views report.

    python3 tools/smoke.py --base https://wewinjps.github.io/draftroom/
"""
from __future__ import annotations

import argparse
import sys

from playwright.sync_api import sync_playwright

CHAMPS = ["Nocturne", "Orianna", "Cassiopeia", "Vi", "Jarvan IV", "Rumble",
          "Ryze", "Ezreal", "Rakan", "Gnar", "Nautilus", "K'Sante",
          "Lee Sin", "Varus", "Ashe", "Bard", "Sion", "Akali", "Sylas", "Lulu"]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="https://wewinjps.github.io/draftroom/")
    args = ap.parse_args()
    errors: list[str] = []

    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)

        page.goto(args.base + "?our=Cloud9&opp=Team%20Liquid&bo=3", wait_until="networkidle")
        page.evaluate("localStorage.clear()")
        page.reload(wait_until="networkidle")

        for tab in ["Opponent scout", "Pool & model", "Prep sheet", "Draft board"]:
            page.click(f"text={tab}")
            page.wait_for_timeout(350)

        box = page.locator("#search")
        for champ in CHAMPS:
            box.click()
            box.fill(champ)
            page.wait_for_timeout(90)
            page.keyboard.press("Enter")
            page.wait_for_timeout(140)

        page.wait_for_timeout(300)
        projection = page.locator("#projection").inner_text().replace("\n", " | ")[:220]
        turn = page.locator("#turnBanner").inner_text().strip()
        print("turn:", turn)
        print("projection:", projection)

        page.click("#finishGame")
        page.wait_for_timeout(400)
        page.locator("[data-win='us']").first.click()
        page.wait_for_timeout(700)

        locks = page.locator("#lockCount").inner_text()
        print("game 2 fearless locks:", locks)
        assert locks.strip() == "10", f"expected 10 locks after one game, got {locks}"

        for tab in ["Opponent scout", "Pool & model", "Prep sheet"]:
            page.click(f"text={tab}")
            page.wait_for_timeout(300)
        page.click("text=Draft board")
        page.wait_for_timeout(300)

        browser.close()

    if errors:
        print("PAGE ERRORS:", *errors[:6], sep="\n  ")
        return 1
    print("no page errors")
    return 0


if __name__ == "__main__":
    sys.exit(main())
