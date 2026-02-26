import { test, expect } from '@playwright/test';

test.describe('Dashboard Page', () => {
    test('should display the dashboard title and period selector', async ({ page }) => {
        // Intercept API calls to return empty data so we can test the UI in isolation
        await page.route('/api/metrics*', async (route) => {
            await route.fulfill({ status: 200, json: null });
        });
        await page.route('/api/space*', async (route) => {
            await route.fulfill({ status: 200, json: null });
        });

        await page.goto('/');

        // Check title
        await expect(page.locator('h1')).toContainText('Team Metrics Dashboard');

        // Check period selector and sync button exist
        await expect(page.getByRole('button', { name: '30 days' })).toBeVisible();
        await expect(page.locator('button', { hasText: 'Sync Now' }).first()).toBeVisible();
    });

    test('should show empty state when no data exists', async ({ page }) => {
        // Intercept to return empty data
        await page.route('/api/metrics*', async (route) => {
            await route.fulfill({ status: 200, json: null });
        });
        await page.route('/api/space*', async (route) => {
            await route.fulfill({ status: 200, json: null });
        });

        await page.goto('/');

        // Check for empty state rendering
        await expect(page.getByText('No data yet')).toBeVisible();
        await expect(page.getByText('Configure your GitHub and Jira credentials')).toBeVisible();
    });

    test('should show loading state and then display data', async ({ page }) => {
        // Mock valid metrics data
        const mockFourKeys = {
            period: 30,
            deploymentFrequency: { deploymentsPerDay: 2.5, totalDeployments: 75, rating: 'elite' },
            leadTimeForChanges: { medianHours: 12.5, averageHours: 14.1, rating: 'elite' },
            changeFailureRate: { rate: 0.05, percentage: "5.0%", totalChanges: 100, failedChanges: 5, rating: 'elite' },
            mttr: { medianHours: 2.5, averageHours: 3.0, totalIncidents: 2, rating: 'high' },
            timeSeries: { deployments: [], leadTime: [] }
        };

        // Create a delayed response to test the loading state
        await page.route('/api/metrics*', async (route) => {
            setTimeout(() => {
                route.fulfill({ status: 200, json: mockFourKeys });
            }, 500);
        });

        // Mock empty space data to focus on FourKeys for this test
        await page.route('/api/space*', async (route) => {
            await route.fulfill({ status: 200, json: null });
        });

        await page.goto('/');

        // Check loading indicator during delay
        await expect(page.getByText('Loading metrics...')).toBeVisible();

        // After loading completes, check if MetricCards are rendered
        await expect(page.getByText('Loading metrics...')).toBeHidden();

        // Data is loaded, Four Keys section should be visible
        await expect(page.getByRole('heading', { name: 'Four Keys (DORA Metrics)' })).toBeVisible();
        await expect(page.getByRole('heading', { name: 'Deployment Frequency', exact: true })).toBeVisible();
        await expect(page.getByText('2.5/day')).toBeVisible();
        await expect(page.getByRole('heading', { name: 'Lead Time for Changes', exact: true })).toBeVisible();
    });

    test('Sync Now button triggers /api/sync endpoint', async ({ page }) => {
        await page.route('/api/metrics*', async (route) => {
            await route.fulfill({ status: 200, json: null });
        });
        await page.route('/api/space*', async (route) => {
            await route.fulfill({ status: 200, json: null });
        });

        // Mock the sync endpoint
        let syncCalled = false;
        await page.route('/api/sync', async (route) => {
            syncCalled = true;
            // Delay to observe the syncing state
            setTimeout(() => {
                route.fulfill({ status: 200, json: { success: true, message: "Sync complete" } });
            }, 300);
        });

        await page.goto('/');

        // Find and click the sync button in the empty state
        const syncButton = page.locator('button', { hasText: 'Sync' }).first();
        await syncButton.click();

        // Verify button text changes to syncing
        await expect(syncButton).toContainText('Syncing...');

        // Verify API was called
        expect(syncCalled).toBe(true);

        // After mock response resolves, the "Last synced: " text should appear
        await expect(page.getByText(/Last synced: .+/)).toBeVisible();
    });
});


