import { expect, test } from '@playwright/test';

test('opens the cemetery, evidence drawer, simulator, and settings', async ({ page }) => {
  await page.goto('/#/cemetery');
  await expect(page.getByRole('heading', { name: 'The living cemetery' })).toBeVisible();
  await expect(page.getByTestId('synthetic-banner')).toContainText('Synthetic demonstration data is active');
  const graves = page.getByRole('button', { name: /CVE-\d{4}-\d+/ });
  await expect(graves).toHaveCount(48);
  await graves.first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(graves.nth(1)).toBeFocused();
  await graves.nth(1).press('Enter');
  await expect(page.getByRole('dialog', { name: /CVE-/ })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Close vulnerability details' }).click();

  await page.getByRole('button', { name: 'Zombie Outbreak Simulator' }).click();
  await expect(page.getByText('Hypothetical simulation — not exploitation evidence.', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Set the rules of the grounds' })).toBeVisible();
});

test('mobile navigation exposes every workspace', async ({ page }, testInfo) => {
  test.skip(!testInfo.project.name.includes('mobile'), 'Mobile navigation assertion');
  await page.goto('/#/cemetery');
  await page.getByRole('button', { name: 'Open navigation' }).click();
  const navigation = page.getByRole('navigation', { name: 'Mobile primary navigation' });
  await expect(navigation).toBeVisible();
  await navigation.getByRole('button', { name: 'AI Gravedigger' }).click();
  await expect(page.getByRole('heading', { name: 'Ask the evidence, not the fog' })).toBeVisible();
});
