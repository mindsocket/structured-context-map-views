import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { FIXTURE_ROOT } from './fixture';

type NodeCounts = { fewest: number; most: number };

/**
 * Records the fewest and most map view nodes on the page at every DOM change from now on, to catch a
 * frame that `expect` polling would miss.
 */
async function recordNodeCounts(page: Page): Promise<() => Promise<NodeCounts>> {
  await page.evaluate(() => {
    const counts = { fewest: Number.POSITIVE_INFINITY, most: 0 };
    (window as Window & { nodeCounts?: NodeCounts }).nodeCounts = counts;
    new MutationObserver(() => {
      const count = document.querySelectorAll('[data-mv-part="node"]').length;
      counts.fewest = Math.min(counts.fewest, count);
      counts.most = Math.max(counts.most, count);
    }).observe(document.body, { childList: true, subtree: true, attributes: true });
  });
  return () => page.evaluate(() => (window as Window & { nodeCounts?: NodeCounts }).nodeCounts as NodeCounts);
}

test.describe('Navigator filter views and highlight mode', () => {
  test('default highlight filter view waits for a parameter, keeps the dropdown open across filter evaluation, switches to filter mode, and persists in the URL', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByLabel('Space').selectOption('space-a');
    await page.getByLabel('Map view').selectOption('sctx-map-view://e2e-tree');

    // E2E tree defaults to byGoal in highlight mode; before a parameter is chosen, all 4 nodes render unhighlighted.
    const nodes = page.locator('[data-mv-part="node"]');
    await expect(nodes).toHaveCount(4);
    await expect(page.locator('[data-highlighted]')).toHaveCount(0);

    const goalTrigger = page.getByRole('button', { name: /Goal/ });
    await goalTrigger.click();
    const growthCheckbox = page.getByRole('checkbox', { name: 'Growth' });
    await expect(growthCheckbox).toBeVisible();
    await growthCheckbox.check();

    // Growth and its descendant task Ship highlight; Trust and Audit dim.
    await expect(page.locator('[data-node-id="g1.md"]')).toHaveAttribute('data-highlighted', 'true');
    await expect(page.locator('[data-node-id="t1.md"]')).toHaveAttribute('data-highlighted', 'true');
    await expect(page.locator('[data-node-id="g2.md"]')).toHaveAttribute('data-highlighted', 'false');
    await expect(page.locator('[data-node-id="t2.md"]')).toHaveAttribute('data-highlighted', 'false');

    // Dropdown stays open across async filter evaluation.
    await expect(growthCheckbox).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(growthCheckbox).toBeHidden();

    // Switch to Filter mode: only Growth and Ship remain, without highlight attributes, and the highlight
    // result's unfiltered graph is never shown while the filter evaluates.
    const nodeCounts = await recordNodeCounts(page);
    await page.getByRole('radio', { name: 'Filter' }).click();
    await expect(nodes).toHaveCount(2);
    expect((await nodeCounts()).most).toBe(2);
    await expect(page.locator('[data-node-id="g1.md"]')).toBeVisible();
    await expect(page.locator('[data-node-id="t1.md"]')).toBeVisible();
    await expect(page.locator('[data-highlighted]')).toHaveCount(0);

    // Reloading the page restores the space, filter view, selected parameter, and Filter mode from the URL.
    await page.reload();
    await expect(nodes).toHaveCount(2);
    await expect(page.locator('[data-node-id="g1.md"]')).toBeVisible();
    await expect(page.locator('[data-node-id="t1.md"]')).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Filter' })).toHaveAttribute('aria-checked', 'true');
  });

  test('composes a region select.filter with parameterised and parameterless filter views', async ({ page }) => {
    await page.goto('/?space=space-a&view=sctx-map-view%3A%2F%2Fe2e-tasks-only');

    // Region filter restricts the map view to tasks only.
    const nodes = page.locator('[data-mv-part="node"]');
    await expect(nodes).toHaveCount(2);
    await expect(page.locator('[data-node-id="t1.md"]')).toBeVisible();
    await expect(page.locator('[data-node-id="t2.md"]')).toBeVisible();

    // Choosing byGoal -> Growth in Filter mode traverses goal -> task before intersecting the region filter.
    await page.getByLabel('Filter view', { exact: true }).selectOption('byGoal');
    await page.getByRole('button', { name: /Goal/ }).click();
    await page.getByRole('checkbox', { name: 'Growth' }).check();
    await page.keyboard.press('Escape');
    await expect(nodes).toHaveCount(1);
    await expect(page.locator('[data-node-id="t1.md"]')).toBeVisible();

    // Parameterless filter view in Highlight mode highlights matches immediately with no parameter dropdowns.
    await page.getByLabel('Filter view', { exact: true }).selectOption('activeOnly');
    await expect(page.getByRole('button', { name: /Goal/ })).toHaveCount(0);
    await page.getByRole('radio', { name: 'Highlight' }).click();
    await expect(nodes).toHaveCount(2);
    await expect(page.locator('[data-node-id="t1.md"]')).toHaveAttribute('data-highlighted', 'true');
    await expect(page.locator('[data-node-id="t2.md"]')).toHaveAttribute('data-highlighted', 'false');
  });

  test('clears filter view state when switching to another space of the same schema', async ({ page }) => {
    await page.goto('/?space=space-a&view=sctx-map-view%3A%2F%2Fe2e-tree');
    await page.getByRole('button', { name: /Goal/ }).click();
    await page.getByRole('checkbox', { name: 'Growth' }).check();
    await page.keyboard.press('Escape');
    await page.getByRole('radio', { name: 'Filter' }).click();
    await expect(page.locator('[data-mv-part="node"]')).toHaveCount(2);

    // Switch to space-b (same schema) and re-open E2E tree: space-a's filter values and Filter mode must not leak.
    await page.getByLabel('Space').selectOption('space-b');
    await page.getByLabel('Map view').selectOption('sctx-map-view://e2e-tree');
    await expect(page.locator('[data-node-id="g3.md"]')).toBeVisible();
    await expect(page.locator('[data-node-id="t3.md"]')).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Highlight' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('[data-highlighted]')).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(page.url()).not.toContain('fp.');
    expect(page.url()).not.toContain('fmode=');
  });

  test('shows none of the previous space while another space loads', async ({ page }) => {
    await page.goto('/?space=space-a&view=sctx-map-view%3A%2F%2Fe2e-tree');
    await expect(page.locator('[data-node-id="g1.md"]')).toBeVisible();

    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route('**/api/spaces/space-b', async (route) => {
      await held;
      await route.continue();
    });
    await page.getByLabel('Space').selectOption('space-b');
    await expect(page.locator('[data-mv-part="node"]')).toHaveCount(0);
    release();
    await expect(page.locator('[data-node-id="g3.md"]')).toBeVisible();
  });

  test('shows an unavailable notice for a missing filter view and recovers when switched to None', async ({ page }) => {
    await page.goto('/?space=space-a&view=sctx-map-view%3A%2F%2Fe2e-missing-filter');

    const notice = page.getByRole('status');
    await expect(notice).toContainText('Filter view "doesNotExist" is not defined in this space or its schema.');
    await expect(page.locator('[data-mv-part="node"]')).toHaveCount(4);

    await page.getByLabel('Filter view').selectOption('');
    await expect(notice).toHaveCount(0);
    await expect(page.locator('[data-mv-part="node"]')).toHaveCount(4);
  });
});

test.describe('Navigator live refresh', () => {
  test('redraws a map filtered by its region and a filter view in place when a shown space file changes, keeping scroll position and the open node', async ({
    page,
  }) => {
    const taskPath = join(FIXTURE_ROOT, 'space-a', 't1.md');
    const original = readFileSync(taskPath, 'utf8');
    try {
      await page.setViewportSize({ width: 320, height: 240 });
      await page.goto('/?space=space-a&view=sctx-map-view%3A%2F%2Fe2e-tasks-only&fview=activeOnly&fmode=filter');
      const task = page.locator('[data-node-id="t1.md"]');
      await expect(task).toContainText('Ship');
      await task.click();
      await expect(page.locator('.details')).toContainText('Ship');

      // Scroll every scrollable box as far as it goes.
      const scrollBefore = await page.evaluate(() => {
        const canvas = document.querySelector<HTMLElement>('[data-mv-part="canvas"]');
        window.scrollTo(1e6, 1e6);
        canvas?.scrollTo(1e6, 1e6);
        return [window.scrollX, window.scrollY, canvas?.scrollLeft, canvas?.scrollTop];
      });
      expect(scrollBefore.some((offset) => offset)).toBe(true);
      const nodeCounts = await recordNodeCounts(page);

      writeFileSync(taskPath, original.replace('title: Ship', 'title: Launch'));

      await expect(task).toContainText('Launch');
      await expect(page.locator('.details')).toContainText('Launch');
      const scrollAfter = await page.evaluate(() => {
        const canvas = document.querySelector<HTMLElement>('[data-mv-part="canvas"]');
        return [window.scrollX, window.scrollY, canvas?.scrollLeft, canvas?.scrollTop];
      });
      expect(scrollAfter).toEqual(scrollBefore);
      expect((await nodeCounts()).fewest).toBeGreaterThan(0);
    } finally {
      writeFileSync(taskPath, original);
    }
  });

  test('lists a map view definition added while the page is open', async ({ page }) => {
    const definitionPath = join(FIXTURE_ROOT, '.sctx', 'map-views', 'e2e-added.json5');
    try {
      await page.goto('/?space=space-a');
      await expect(page.locator('[data-mv-part="node"]').first()).toBeVisible();
      writeFileSync(
        definitionPath,
        JSON.stringify({
          $id: 'sctx-map-view://e2e-added',
          title: 'Added while open',
          schema: 'sctx://e2e-nav',
          regions: [{ id: 'main', layout: { type: 'tree' } }],
        }),
      );
      await expect(page.getByLabel('Map view').locator('option', { hasText: 'Added while open' })).toHaveCount(1);
    } finally {
      rmSync(definitionPath, { force: true });
    }
  });
});
