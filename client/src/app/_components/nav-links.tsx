import {
	BadgePercentIcon,
	DropletsIcon,
	FlaskConicalIcon,
	Flower2Icon,
	HeartIcon,
	LeafIcon,
	ShieldCheckIcon,
	SparklesIcon,
	SunIcon,
} from "lucide-react";

import type { LinkItemType } from "./sheard";

export const productLinks: LinkItemType[] = [
	{
		label: "Cleansers",
		href: "/search?tag=Cleanser",
		description: "Gentle face washes for your daily routine",
		icon: <DropletsIcon />,
	},
	{
		label: "Acne & blemishes",
		href: "/search?tag=Acne%20%26%20Blemishes",
		description: "Shop targeted care for breakouts and blemishes",
		icon: <HeartIcon />,
	},
	{
		label: "Face serums",
		href: "/search?tag=Face%20Serum",
		description: "Concentrated formulas for focused skin concerns",
		icon: <FlaskConicalIcon />,
	},
	{
		label: "Moisturizers",
		href: "/search?tag=Moisturizer",
		description: "Daily hydration for soft, comfortable skin",
		icon: <Flower2Icon />,
	},
	{
		label: "Anti-aging",
		href: "/search?tag=Anti-Aging",
		description: "Explore products tagged for anti-aging care",
		icon: <SparklesIcon />,
	},
	{
		label: "Dark spots",
		href: "/search?tag=Dark%20Spots",
		description: "Browse products for dark spots and uneven tone",
		icon: <SunIcon />,
	},
];

export const companyLinks: LinkItemType[] = [
	{
		label: "Golden Pearl",
		href: "/search?brand=Golden%20Pearl",
		description: "Shop Golden Pearl skincare",
		icon: <BadgePercentIcon />,
	},
	{
		label: "Eveline",
		href: "/search?brand=Eveline",
		description: "Shop Eveline skincare",
		icon: <ShieldCheckIcon />,
	},
	{
		label: "Skin1004",
		href: "/search?brand=Skin1004",
		description: "Shop Skin1004 skincare",
		icon: <LeafIcon />,
	},
	{
		label: "oneskin",
		href: "/search?brand=oneskin",
		description: "Shop oneskin skincare",
		icon: <SparklesIcon />,
	},
];

export const companyLinks2: LinkItemType[] = [
	{
		label: "Medicube",
		href: "/search?brand=Medicube",
		icon: <SparklesIcon />,
	},
	{
		label: "Elmore",
		href: "/search?brand=Elmore",
		icon: <Flower2Icon />,
	},
	{
		label: "Anua",
		href: "/search?brand=Anua",
		icon: <DropletsIcon />,
	},
	{
		label: "Eminence",
		href: "/search?brand=Eminence",
		icon: <HeartIcon />,
	},
	{
		label: "Jenpharm",
		href: "/search?brand=Jenpharm",
		icon: <FlaskConicalIcon />,
	},
];
