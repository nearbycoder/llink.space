import { expect, test } from "@playwright/test";
import { featureGroups } from "../src/components/marketing/features";
import demo from "../src/components/marketing/demo-chapters.json" with {
	type: "json",
};

test("homepage layout is styled on a fresh visit and refresh before hydration", async ({
	page,
}) => {
	// Let inline React streaming scripts reveal the server-rendered content.
	await page.route("**/*", (route) =>
		route.request().resourceType() === "script"
			? route.abort()
			: route.continue(),
	);
	const hero = page.locator(".marketing-hero");
	await page.goto("/", { waitUntil: "domcontentloaded" });
	await expect(hero).toBeVisible();
	await expect(hero).toHaveCSS("display", "grid");
	await page.reload({ waitUntil: "domcontentloaded" });
	await expect(hero).toBeVisible();
	await expect(hero).toHaveCSS("display", "grid");
});

test("marketing guide includes all listed features and filters by category", async ({
	page,
}) => {
	await page.goto("/");
	await expect(
		page.getByRole("link", { name: "Sign in", exact: true }),
	).toBeVisible();
	const count = featureGroups.reduce((sum, group) => sum + group.features.length, 0);
	const designCount = featureGroups[0].features.length;
	const headings = page.locator(".marketing-feature-group h4");
	await expect(headings).toHaveCount(count);
	for (const group of featureGroups)
		for (const feature of group.features)
			await expect(
				page.getByRole("heading", { name: feature.name, exact: true }),
			).toBeVisible();
	await page
		.getByRole("button", { name: `Make it yours ${designCount}`, exact: true })
		.click();
	await expect(headings).toHaveCount(designCount);
	await expect(
		page.getByRole("heading", { name: "Event blocks", exact: true }),
	).toBeVisible();
	await page
		.getByRole("button", { name: `Everything ${count}`, exact: true })
		.click();
	await expect(headings).toHaveCount(count);
	await page
		.getByText("Do saved views and reading lists sync between devices?", {
			exact: true,
		})
		.click();
	await expect(
		page.getByText("No. Named dashboard filters", { exact: false }),
	).toBeVisible();
});

test("recorded demo waits for playback and chapter buttons seek the real video", async ({
	page,
}) => {
	const mediaRequests: string[] = [];
	page.on("request", (request) => {
		if (new URL(request.url()).pathname === "/api/demo-video")
			mediaRequests.push(request.url());
	});
	await page.goto("/");
	await expect(
		page.getByRole("link", { name: "Sign in", exact: true }),
	).toBeVisible();
	const video = page.locator("video");
	await expect(video).toHaveAttribute("preload", "none");
	expect(await video.evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
	expect(mediaRequests).toHaveLength(0);
	await page
		.getByRole("button", { name: "Watch the product tour", exact: false })
		.click();
	await expect
		.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
		.toBeGreaterThan(0);
	await expect
		.poll(() => video.evaluate((v: HTMLVideoElement) => v.videoWidth))
		.toBe(1280);
	expect(await video.getAttribute("poster")).toContain(`v=${demo.version}`);
	expect(await video.locator("track").getAttribute("src")).toContain(
		`v=${demo.version}`,
	);
	expect(
		mediaRequests.every(
			(url) => new URL(url).searchParams.get("v") === demo.version,
		),
	).toBe(true);
	await expect
		.poll(() =>
			video.evaluate(
				(v: HTMLVideoElement) => v.textTracks[0]?.cues?.length ?? 0,
			),
		)
		.toBeGreaterThan(0);
	const duration = await video.evaluate((v: HTMLVideoElement) => v.duration);
	expect(Math.round(duration)).toBe(Number.parseInt(demo.durationLabel, 10));
	for (const chapter of demo.chapters) {
		await page.getByRole("button", { name: new RegExp(chapter.title) }).click();
		await expect
			.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
			.toBeGreaterThanOrEqual(chapter.time);
		await video.evaluate((v: HTMLVideoElement) => v.pause());
		await expect(video).toHaveAttribute("controls", "");
	}
	await page.getByText("Read the walkthrough", { exact: true }).click();
	await expect(page.locator(".marketing-transcript li")).toHaveCount(4);
	const captions = await page.request.get("/demo/product-tour.vtt");
	expect(captions.ok()).toBe(true);
	expect(await captions.text()).toContain("WEBVTT");
});

test("marketing page remains readable on mobile and respects reduced motion", async ({
	page,
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/");
	await expect(
		page.getByRole("link", { name: "Sign in", exact: true }),
	).toBeVisible();
	await expect(page.getByRole("heading", { level: 1 })).toContainText(
		"Everything you make,",
	);
	expect(
		await page.evaluate(
			() => document.documentElement.scrollWidth <= innerWidth,
		),
	).toBe(true);
	expect(
		await page
			.locator(".marketing-hero-copy")
			.evaluate((el) => getComputedStyle(el).animationName),
	).toBe("none");
	await page
		.getByRole("link", { name: "Watch the tour", exact: true })
		.click();
	await expect(page).toHaveURL(/#tour$/);
	await expect(
		page.getByRole("heading", { name: "See it come together.", exact: true }),
	).toBeVisible();
	const shareCount = featureGroups.find((group) => group.id === "share")!.features.length;
	await page
		.getByRole("button", { name: `Take it everywhere ${shareCount}`, exact: true })
		.click();
	await expect(page.locator(".marketing-feature-group h4")).toHaveCount(shareCount);
	expect(
		await page.evaluate(
			() => document.documentElement.scrollWidth <= innerWidth,
		),
	).toBe(true);
});
