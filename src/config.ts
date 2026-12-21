import type {
	ExpressiveCodeConfig,
	LicenseConfig,
	NavBarConfig,
	ProfileConfig,
	SiteConfig,
} from "./types/config";
import { LinkPreset } from "./types/config";

export const siteConfig: SiteConfig = {
	title: "DavidingPlus's Blog",
	subtitle: "🕊️ world peace",
	lang: "zh_CN", // Language code, e.g. 'en', 'zh_CN', 'ja', etc.
	themeColor: {
		hue: 240, // Adapt the old site's blue palette to Fuwari's OKLCH theme.
		fixed: false, // Hide the theme color picker for visitors
	},
	banner: {
		enable: true,
		src: "/images/home/top.webp",
		position: "center", // Equivalent to object-position, only supports 'top', 'center', 'bottom'. 'center' by default
		credit: {
			enable: false, // Display the credit text of the banner image
			text: "", // Credit text to be displayed
			url: "", // (Optional) URL link to the original artwork or artist's page
		},
	},
	background: "/images/home/background.webp",
	toc: {
		enable: true, // Display the table of contents on the right side of the post
		depth: 6, // Number of heading levels to show, starting from the shallowest heading
	},
	favicon: [
		{ src: "/favicon.ico" },
		{ src: "/assets/favicon-16x16.webp", sizes: "16x16" },
		{ src: "/assets/favicon-32x32.webp", sizes: "32x32" },
		{
			src: "/assets/apple-touch-icon.webp",
			sizes: "180x180",
			rel: "apple-touch-icon",
		},
	],
};

export const footerConfig: {
	since: number;
	image: string;
	beian?: string;
	policeBeian?: string;
	policeBeianCode?: string;
} = {
	since: 2023,
	image: "/images/home/bottom.webp",
	beian: "蜀ICP备2024088070号",
	policeBeian: "川公网安备51019002011222号",
	policeBeianCode: "51019002011222",
};

export const navBarConfig: NavBarConfig = {
	links: [
		LinkPreset.Home,
		LinkPreset.Archive,
		{
			name: "友链",
			url: "/friends/",
		},
		{
			name: "相册",
			url: "/gallery/",
		},
		LinkPreset.About,
		{
			name: "站点主页",
			url: "https://davidingplus.cn/", // Internal links should not include the base path, as it is automatically added
			external: true, // Show an external link icon and will open in a new tab
		},
	],
};

export const profileConfig: ProfileConfig = {
	avatar: "/assets/android-chrome-512x512.webp",
	name: "DavidingPlus",
	bio: "Self-discipline is key in life.",
	links: [
		{
			name: "GitHub",
			icon: "fa6-brands:github",
			url: "https://github.com/DavidingPlus",
		},
		{
			name: "QQ",
			icon: "fa6-brands:qq",
			url: "/qq/",
		},
		{
			name: "微信",
			icon: "fa6-brands:weixin",
			url: "/wechat/",
		},
		{
			name: "邮箱",
			icon: "fa6-solid:envelope",
			url: "mailto:davidingplus@qq.com",
		},
	],
};

export const licenseConfig: LicenseConfig = {
	enable: true,
	name: "CC BY-NC-SA 4.0",
	url: "https://creativecommons.org/licenses/by-nc-sa/4.0/",
};

export const expressiveCodeConfig: ExpressiveCodeConfig = {
	// Note: Some styles (such as background color) are being overridden, see the astro.config.mjs file.
	// Please select a dark theme, as this blog theme currently only supports dark background color
	theme: "github-dark",
};
