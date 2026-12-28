import { create } from "zustand";
import { followOtherTabs } from "@/storage/followOtherTabs";
import { safeStorage } from "@/storage/safeStorage";
import { colourThemeStorage } from "@/storage/storageKeys";
import { ColourTheme } from "@/types/ColourTheme";

interface ColourThemeState {
	chosen: ColourTheme | null;
	choose: (theme: ColourTheme) => void;
}

function storedChoice(): ColourTheme | null {
	const stored = safeStorage.getItem(colourThemeStorage.key);
	return Object.values(ColourTheme).find((theme) => theme === stored) ?? null;
}

// Null until the visitor chooses, so the text pages follow the system setting.
export const useColourThemeStore = create<ColourThemeState>()((set) => ({
	chosen: storedChoice(),
	choose: (theme) => {
		safeStorage.setItem(colourThemeStorage.key, theme);
		set({ chosen: theme });
	},
}));

followOtherTabs(colourThemeStorage.key, () => useColourThemeStore.setState({ chosen: storedChoice() }));
