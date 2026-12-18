import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright-core';
import { build, preview } from 'vite';
import backend from '../../backend/dist/main.js';
import fixture from '../../backend/test/central-fixture.cjs';

const port = Number(process.env.MESSENGER_TEST_PORT ?? 5187);
const origin = 'http://127.0.0.1:' + port;
const localWeb = { host: '127.0.0.1', port, strictPort: true };
const targets = { alice: 'alice@example.test', bob: 'bob@example.test' };

async function until(check, timeout = 8_000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
        if (await check()) return;
        await delay(50);
    }
    assert.fail('Expected state did not appear before timeout');
}

test('React sign-in, MFA, HTTP retry, two-user sync, reconnect, and logout', { timeout: 420_000 }, async (t) => {
    const central = await fixture.startCentral();
    let gateway = backend.createGateway({ apiBase: central.apiBase, origins: [origin], path: '/api/realtime' });
    const outDir = await mkdtemp(join(tmpdir(), 'messaging-e2e-'));
    let web;
    let browser;
    t.after(async () => {
        await Promise.all([
            browser?.close(),
            gateway.io.close(),
            central.close(),
            web && new Promise((resolve) => web.httpServer.close(resolve)),
        ]);
        await rm(outDir, { recursive: true, force: true });
    });
    const gatewayUrl = await fixture.listen(gateway.httpServer);
    process.env.VITE_MESSENGER_API_BASE_URL = central.apiBase;
    process.env.VITE_SOCKET_URL = gatewayUrl;
    process.env.VITE_SOCKET_PATH = '/api/realtime';
    await build({ build: { outDir, emptyOutDir: false, reportCompressedSize: false } });
    web = await preview({ build: { outDir }, preview: localWeb });
    browser = await chromium.launch({ channel: process.env.MESSENGER_BROWSER_CHANNEL || 'chrome' });
    const aliceContext = await browser.newContext();
    const bobContext = await browser.newContext();
    await bobContext.grantPermissions(['notifications'], { origin });
    await bobContext.addInitScript(() => {
        window.alertTags = [];
        ServiceWorkerRegistration.prototype.showNotification = async (_title, options) => {
            window.alertTags.push(options.tag);
        };
    });
    let [alice, bob] = await Promise.all([aliceContext.newPage(), bobContext.newPage()]);
    alice.setDefaultTimeout(20_000);
    bob.setDefaultTimeout(20_000);
    await Promise.all([
        alice.goto(origin, { waitUntil: 'commit', timeout: 60_000 }),
        bob.goto(origin, { waitUntil: 'commit', timeout: 60_000 }),
    ]);
    await Promise.all([
        alice.getByLabel('ایمیل', { exact: true }).waitFor({ timeout: 75_000 }),
        bob.getByLabel('ایمیل', { exact: true }).waitFor({ timeout: 75_000 }),
    ]);

    async function sendCode(page, email) {
        await page.getByLabel('ایمیل', { exact: true }).fill(email);
        await page.getByRole('button', { name: 'ارسال کد ورود' }).click();
        await page.getByLabel('کد شش‌رقمی ایمیل').waitFor();
    }

    async function verifyEmail(page) {
        const input = page.getByLabel('کد شش‌رقمی ایمیل');
        await input.fill('۰۱۲۳۴۵');
        assert.equal(await input.inputValue(), '012345');
        await page.getByRole('button', { name: 'تأیید و ورود' }).click();
    }

    await sendCode(alice, targets.alice);
    const resend = alice.waitForResponse((response) => response.url().endsWith('/auth/code') && response.request().method() === 'POST');
    await alice.getByRole('button', { name: 'ارسال مجدد کد' }).click();
    const resent = await resend;
    assert.ok(resent.request().postDataJSON().previousId);
    assert.equal(resent.status(), 200);
    await verifyEmail(alice);
    await alice.getByRole('alert').getByText('کد دوم را وارد کنید.').waitFor();
    const mfa = alice.getByLabel('کد برنامهٔ احراز هویت یا کد بازیابی');
    await mfa.fill('incorrect');
    await alice.getByRole('button', { name: 'تأیید و ورود' }).click();
    await alice.getByRole('alert').getByText('کد دوم اشتباه است.').waitFor();
    await mfa.fill('recovery-code');
    await alice.getByRole('button', { name: 'تأیید و ورود' }).click();
    await alice.getByRole('button', { name: 'خروج', exact: true }).waitFor();

    await sendCode(bob, targets.bob);
    await verifyEmail(bob);
    await bob.getByRole('button', { name: 'خروج', exact: true }).waitFor();
    await until(() => gateway.io.of('/').sockets.size === 2);
    assert.ok(await alice.evaluate(() => !!localStorage.getItem('najva.session.v1')));
    await bob.getByRole('button', { name: 'خاموش کردن اعلان‌ها' }).click();
    await bob.getByRole('button', { name: 'فعال کردن اعلان‌ها' }).click();
    await bob.getByRole('button', { name: 'خاموش کردن اعلان‌ها' }).waitFor();
    assert.deepEqual(await aliceContext.cookies(), []);
    assert.deepEqual(await bobContext.cookies(), []);

    async function openConversation(page, email) {
        await page.getByRole('button', { name: 'گفتگوی جدید', exact: true }).click();
        await page.getByLabel('ایمیل کامل مخاطب').fill(email);
        await page.getByRole('button', { name: 'باز کردن گفتگو' }).click();
        await page.getByRole('textbox', { name: 'متن پیام' }).waitFor();
    }

    async function send(page, text) {
        await page.getByRole('textbox', { name: 'متن پیام' }).fill(text);
        await page.getByRole('button', { name: 'ارسال', exact: true }).click();
    }

    await openConversation(alice, targets.bob);
    const liveText = '<b>پیام زنده</b>';
    await send(alice, liveText);
    await alice.getByRole('img', { name: 'ارسال شد' }).waitFor();
    await bob.getByText(liveText, { exact: true }).waitFor();
    assert.equal(await alice.getByRole('img', { name: 'خوانده شد' }).count(), 0);
    await openConversation(bob, targets.alice);
    await bob.getByText(liveText, { exact: true }).last().waitFor({ timeout: 5_000 });
    assert.equal(await bob.locator('b').filter({ hasText: 'پیام زنده' }).count(), 0);
    await alice.getByRole('img', { name: 'خوانده شد' }).waitFor({ timeout: 5000 });
    assert.equal(central.notifications.length, 1);
    await until(() => bob.evaluate(() => window.alertTags.length === 1));

    central.failNextSend();
    await send(alice, 'پیام با ارسال دوباره');
    await alice.getByRole('button', { name: 'ارسال دوباره' }).click();
    await until(() => central.attempts.length === 3);
    assert.deepEqual(central.attempts[1], central.attempts[2]);
    assert.equal(central.messages.filter(({ text }) => text === 'پیام با ارسال دوباره').length, 1);
    await bob.getByText('پیام با ارسال دوباره', { exact: true }).last().waitFor();
    assert.equal(await alice.locator('time').count(), 2);

    await gateway.io.close();
    const requestCount = central.notifications.length;
    await send(alice, 'پیام هنگام قطع سوکت');
    await until(() => central.messages.some(({ text }) => text === 'پیام هنگام قطع سوکت'));
    assert.equal(central.notifications.length, requestCount);
    await bob.getByRole('region').getByText('پیام هنگام قطع سوکت', { exact: true }).waitFor({ timeout: 10000 });

    for (let index = 0; index < 55; index++) central.addMessage('alice', 'پیام ازدست‌رفته ' + index);
    gateway = backend.createGateway({ apiBase: central.apiBase, origins: [origin], path: '/api/realtime' });
    await fixture.listen(gateway.httpServer, Number(new URL(gatewayUrl).port));
    await until(() => gateway.io.of('/').sockets.size === 2, 15_000);
    await bob.getByText('پیام ازدست‌رفته 0', { exact: true }).last().waitFor();
    await bob.getByText('پیام ازدست‌رفته 54', { exact: true }).last().waitFor();
    assert.equal(await bob.locator('time').count(), 58);
    await until(() => bob.evaluate(() => window.alertTags.length === 58));
    assert.equal(await bob.evaluate(() => new Set(window.alertTags).size), 58);
    assert.ok(central.requests.some(({ path, before }) => path.endsWith('/messages') && before));

    await bob.setViewportSize({ width: 390, height: 844 });
    await bob.getByRole('button', { name: 'بازگشت به گفتگوها' }).click();
    assert.equal(await bob.getByRole('textbox', { name: 'متن پیام' }).isVisible(), false);
    await bob.getByRole('button', { name: 'گفتگوی جدید', exact: true }).click();
    const sheet = bob.getByRole('dialog');
    await sheet.waitFor();
    await sheet.evaluate(el => Promise.all(el.getAnimations().map(anim => anim.finished)));
    const bounds = await sheet.boundingBox();
    assert.ok(Math.abs(bounds.y + bounds.height - 844) < 1 && bounds.width === 390);
    if (process.env.NAJVA_SCREENSHOT) await bob.screenshot({path: process.env.NAJVA_SCREENSHOT});
    await bob.mouse.move(195, bounds.y + 14);
    await bob.mouse.down();
    await bob.mouse.move(195, bounds.y + 110, {steps: 6});
    await bob.mouse.up();
    await sheet.waitFor({state:'hidden',timeout:3000});
    await bob.getByRole('button', { name: /Alice/ }).click();
    await bob.getByRole('textbox', { name: 'متن پیام' }).waitFor();
    assert.equal(await bob.getByRole('complementary', { name: 'فهرست گفتگوها' }).isVisible(), false);
    assert.equal(await bob.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);

    const composer = bob.getByRole('textbox', { name: 'متن پیام' });
    await composer.fill('خط اول');
    await composer.press('Shift+Enter');
    assert.equal(await composer.inputValue(), 'خط اول\n');
    await bob.keyboard.insertText('ادامه');
    await composer.press('Enter');
    await until(() => central.messages.at(-1)?.text === 'خط اول\nادامه');

    await bob.getByRole('img', { name: 'خوانده شد' }).waitFor({timeout:5000});
    await alice.getByRole('button', { name: 'خروج', exact: true }).click();
    await alice.getByRole('button', { name: 'ارسال کد ورود' }).waitFor();
    await until(() => gateway.io.of('/').sockets.size === 1);
    assert.ok(central.requests.some(({ path, method }) => path === '/auth/logout' && method === 'POST'));
    assert.equal(await alice.locator('time').count(), 0);
    await bob.close();
    bob = await bobContext.newPage();
    await bob.goto(origin, { waitUntil: 'domcontentloaded' });
    await bob.getByRole('button', { name: 'خروج', exact: true }).waitFor();
    assert.equal(await alice.evaluate(() => localStorage.getItem('najva.session.v1')), null);
    await bob.getByRole('button', { name: /Alice/ }).waitFor();
    assert.equal(await bob.evaluate(() => window.alertTags.length), 0);
    await bob.evaluate(() => {
        const key = 'najva.session.v1';
        const s = JSON.parse(localStorage.getItem(key));
        localStorage.setItem(key, JSON.stringify({ ...s, expiresAt: new Date(0).toISOString() }));
    });
    await bob.reload();
    await bob.getByRole('button', { name: 'ارسال کد ورود' }).waitFor();
    assert.equal(await bob.evaluate(() => localStorage.getItem('najva.session.v1')), null);
});

