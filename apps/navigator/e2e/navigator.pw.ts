import { expect, test } from '@playwright/test';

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

    // Switch to Filter mode: only Growth and Ship remain, without highlight attributes.
    await page.getByRole('radio', { name: 'Filter' }).click();
    await expect(nodes).toHaveCount(2);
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
