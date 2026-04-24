import asyncio
from playwright.async_api import async_playwright

async def run():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page()
        
        errors = []
        page.on("console", lambda msg: errors.append(f"CONSOLE {msg.type}: {msg.text}") if msg.type in ["error", "warning"] else None)
        page.on("pageerror", lambda err: errors.append(f"PAGE ERROR: {err}"))
        
        print("Navigating...")
        await page.goto("http://localhost:8080/index.html")
        await page.wait_for_timeout(1000)
        
        print("Uploading file...")
        try:
            await page.set_input_files("#input-import", "/Volumes/Download/piping-iso-1776962779318.json")
            await page.wait_for_timeout(1000)
        except Exception as e:
            print(f"Failed to upload: {e}")
            
        print("Errors:")
        for e in errors:
            print(e)
            
        await browser.close()

asyncio.run(run())
