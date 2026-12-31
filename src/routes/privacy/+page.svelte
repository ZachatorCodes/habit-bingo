<script lang="ts">
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import Seo from '#lib/components/ui/Seo.svelte';
</script>

<Seo
	title="Privacy"
	description="What Habit Bingo stores about you, why, and how to delete it."
	path="/privacy"
/>

<PageHeader class="mx-auto w-[calc(100%-2rem)] max-w-2xl md:max-w-[720px]" title="Privacy" />

<article
	class="mx-auto mb-8 w-[calc(100%-2rem)] max-w-2xl panel p-5 leading-relaxed text-ink md:max-w-[720px]"
>
	<p class="text-sm text-muted">Last updated December 30, 2026</p>

	<h2 class="mt-8 text-[22px] font-extrabold">What we store</h2>
	<ul class="mt-2 list-disc space-y-1 pl-5">
		<li>Your account: username, display name, avatar, timezone, and how you sign in.</li>
		<li>
			Your profile photo, if you add one. It is cropped on your device, so the original is never
			uploaded.
		</li>
		<li>If you sign in with Google: your Google account ID and email address.</li>
		<li>
			When you sign in: your IP address and browser type, to keep your account secure. We also use
			IP addresses to limit repeated sign-in, sign-up and password-reset attempts.
		</li>
		<li>Your habits, bingo cards, check-ins, rewards, groups, and reactions.</li>
		<li>When you last used the app, so friends who were active recently show first.</li>
	</ul>

	<h2 class="mt-8 text-[22px] font-extrabold">Cookies</h2>
	<p class="mt-2">
		We only use essential cookies: the one that keeps you signed in. There are no advertising or
		tracking cookies.
	</p>

	<h2 class="mt-8 text-[22px] font-extrabold">Analytics</h2>
	<p class="mt-2">
		We use Vercel Web Analytics, which counts page views without cookies and without identifying
		you.
	</p>

	<h2 class="mt-8 text-[22px] font-extrabold">Who can see your data</h2>
	<p class="mt-2">
		People who share a group with you can see your profile photo, card, check-ins and highlights,
		except habits you mark private. Your group also sees a shared monthly total, which counts
		private habits without naming them. We never sell your data.
	</p>

	<h2 class="mt-8 text-[22px] font-extrabold">Deleting your data</h2>
	<p class="mt-2">
		Delete your account from Me → Delete account and everything about you is removed.
	</p>

	<h2 class="mt-8 text-[22px] font-extrabold">Contact</h2>
	<p class="mt-2">
		Questions? Email <a class="underline" href="mailto:zachatorcodes@gmail.com">
			zachatorcodes@gmail.com
		</a>.
	</p>
</article>
