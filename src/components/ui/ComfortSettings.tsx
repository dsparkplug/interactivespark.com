import { type ReactNode, useId, useState } from "react";
import { Link } from "react-router";
import { type Comfort, defaultComfort, useComfortStore } from "@/comfort/comfortStore";
import {
	cardsStaySetting,
	comfortIntro,
	comfortReset,
	easyMovementSetting,
	motionLabels,
	motionSetting,
	startlingScenesSetting,
	stopForEyesSetting,
} from "@/content/controls";
import { accessibilityPage } from "@/content/pageMeta";
import { MotionPreference } from "@/types/MotionPreference";
import styles from "./ComfortSettings.module.css";

interface SettingProps {
	label: string;
	hint: string;
	checked: boolean;
	onChange: (checked: boolean) => void;
}

function Setting({ label, hint, checked, onChange }: SettingProps): ReactNode {
	const hintId = useId();
	return (
		<div className={styles.setting}>
			<label className={styles.label}>
				<input
					type="checkbox"
					className={styles.checkbox}
					checked={checked}
					aria-describedby={hintId}
					onChange={(event) => onChange(event.target.checked)}
				/>
				{label}
			</label>
			<p id={hintId} className={styles.hint}>{hint}</p>
		</div>
	);
}

function MotionChoice(): ReactNode {
	const hintId = useId();
	const name = useId();
	const motion = useComfortStore((state) => state.motion);
	const setMotion = useComfortStore((state) => state.setMotion);
	return (
		<fieldset className={styles.setting} aria-describedby={hintId}>
			<legend className={styles.choiceLegend}>{motionSetting.label}</legend>
			<div className={styles.choices}>
				{Object.values(MotionPreference).map((choice) => (
					<label key={choice} className={styles.label}>
						<input
							type="radio"
							className={styles.checkbox}
							name={name}
							checked={motion === choice}
							onChange={() => setMotion(choice)}
						/>
						{motionLabels[choice]}
					</label>
				))}
			</div>
			<p id={hintId} className={styles.hint}>{motionSetting.hint}</p>
		</fieldset>
	);
}

// The visitor's comfort settings, which apply as soon as they change.
export function ComfortSettings(): ReactNode {
	const comfort = useComfortStore();
	// Counts the resets, so the screen reader's confirmation is replaced and read again on every one.
	const [resets, setResets] = useState(0);
	const atDefaults = (Object.keys(defaultComfort) as (keyof Comfort)[]).every((key) => comfort[key] === defaultComfort[key]);

	// Unavailable rather than disabled at the defaults, so a keyboard user who has just pressed it keeps focus on it.
	function reset(): void {
		if (atDefaults)
			return;

		comfort.reset();
		setResets(resets + 1);
	}

	return (
		<div className={styles.comfort}>
			<p className={styles.intro}>{comfortIntro}</p>
			<MotionChoice />
			<Setting {...startlingScenesSetting} checked={comfort.startlingScenes} onChange={comfort.setStartlingScenes} />
			<Setting {...cardsStaySetting} checked={comfort.cardsStay} onChange={comfort.setCardsStay} />
			<Setting {...easyMovementSetting} checked={comfort.easyMovement} onChange={comfort.setEasyMovement} />
			{comfort.easyMovement && <Setting {...stopForEyesSetting} checked={comfort.stopForEyes} onChange={comfort.setStopForEyes} />}
			<button type="button" className={styles.reset} aria-disabled={atDefaults} onClick={reset}>{comfortReset.label}</button>
			<Link className={styles.statement} to={accessibilityPage.path}>About accessibility</Link>
			<p className="visually-hidden" role="status">
				{resets > 0 && atDefaults && <span key={resets}>{comfortReset.done}</span>}
			</p>
		</div>
	);
}
