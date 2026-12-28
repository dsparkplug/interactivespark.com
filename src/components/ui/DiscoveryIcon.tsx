import type { ReactNode } from "react";
import { DiscoveryType } from "@/experience/types/Discovery";
import { musicNotePath } from "./MusicNoteIcon";

interface DiscoveryIconProps {
	type: DiscoveryType;
	size?: number;
}

const shapes: Record<DiscoveryType, ReactNode> = {
	[DiscoveryType.Kangaroo]: <path fill="currentColor" d="M6.6 2.2 7.9 5c1.8.1 3 1.1 3.3 2.6 2.9.6 4.9 3.1 5.1 6.4.1 1.4-.2 2.7-.8 3.7l6.3 3.1V22l-7.6-1.6-1.6 1.1H7.9v-1.1l2.4-.6c-.6-1-.8-2.4-.4-3.9L8.4 14.4l-1.3.8-.5-.6 2-2.1.1-2.4C7.8 10.1 6.9 9.5 6.4 8.7l-2.3.1c-.6 0-.8-.6-.4-1l2.3-2.1Z" />,
	[DiscoveryType.Koala]: <path fill="currentColor" fillRule="evenodd" d="M5.5 4a4 4 0 0 0-1.6 7.7A7.5 7 0 1 0 20.1 11.7 4 4 0 1 0 15 6.4a7.6 7.6 0 0 0-6 0A4 4 0 0 0 5.5 4Zm6.5 8a1.9 2.7 0 1 0 0 5.4 1.9 2.7 0 1 0 0-5.4ZM8.6 11a1 1 0 1 0 0 2 1 1 0 1 0 0-2Zm6.8 0a1 1 0 1 0 0 2 1 1 0 1 0 0-2Z" />,
	[DiscoveryType.Possum]: (
		<>
			<path fill="currentColor" fillRule="evenodd" d="M4.6 13.2C4.2 9.8 5.8 6.9 9 6.2c1.7-.4 3.4-.2 4.8.4l1.3-4c.2-.7 1.1-.7 1.3 0l.7 2.4c1.3.6 2.3 1.6 2.9 2.7l1.7.8c.4.2.4.8-.1 1l-2 .5c-.7 1.1-1.9 1.8-3.2 1.8l-.4 1.4Zm13.3-6.4a1.05 1.05 0 1 0 0 2.1 1.05 1.05 0 1 0 0-2.1Z" />
			<path fill="currentColor" d="M5.4 12.6c.9.3 1.4 1 1.3 1.8-1.4 1.5-1.8 3.3-1.2 4.6.6 1.2 2.1 1.5 3 .7.4-.4 1.1-.2 1.1.4 0 1.8-1.8 3.2-3.9 3-2.5-.2-4.2-2.6-3.9-5.4.2-2.1 1.5-4 3.6-5.1Z" />
		</>
	),
	[DiscoveryType.Goanna]: <path fill="currentColor" d="M12 1.5c.9 0 1.6.9 1.6 2.2 0 .8-.3 1.5-.6 2l.3 1.6 2.2-1.4.9.9-2.9 2.4.4 3.4 2.8 1.5-.6 1.1-2.1-.8c-.1 1.4-.5 2.6-1.1 3.6.6 1.3 1.6 2.3 3 3l-.6.9c-2-.6-3.4-1.8-4.2-3.3-.7-.9-1-2-1.1-3.2l-2.1.8-.6-1.1 2.8-1.5.4-3.4L7.6 6.8l.9-.9 2.2 1.4.3-1.6c-.3-.5-.6-1.2-.6-2 0-1.3.7-2.2 1.6-2.2Z" />,
	[DiscoveryType.MountainBike]: (
		<g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
			<circle cx="5.5" cy="16.5" r="4" />
			<circle cx="18.5" cy="16.5" r="4" />
			<path d="M5.5 16.5 9.5 9h7l2 7.5M9.5 9l3 7.5h-7M16.5 9l-4 7.5M15 5.5h2.5L16.5 9M8 6.5h3" />
		</g>
	),
	[DiscoveryType.Biker]: (
		<>
			<g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
				<circle cx="5" cy="18" r="3.5" />
				<circle cx="19" cy="18" r="3.5" />
				<path d="M5 18l3.5-6h6.5l4 6M8.5 12l3.5 6h3l-2-6M10.5 7.5l3 3.5-2.5 3" />
			</g>
			<circle fill="currentColor" cx="14.5" cy="4" r="2" />
			<path fill="currentColor" d="M9.6 6.2 13.4 5.6l2.4 4.6-1.6.9-1.9-2.6-2.7.4Z" />
		</>
	),
	[DiscoveryType.Hiker]: (
		<>
			<circle fill="currentColor" cx="12.5" cy="3.4" r="2" />
			<path fill="currentColor" d="M10.4 6.6c.4-.6 1.2-.9 1.9-.7l1.3.4c.7.2 1.2.7 1.4 1.4l.9 3.1 2.4 1.1-.6 1.3-2.9-1.2-.7-1.9-.9 3.6 2.4 2.6.9 5.6h-1.8l-1-4.8-2.1-2-1.1 2.6-2.8 4.2-1.5-.9 2.6-4 1.4-6.3-1.3.8v2.7H8.6V9.1Z" />
			<path fill="currentColor" d="M7.2 7.4c0-.6.5-1 1-1h1.6l-1 5.8H7.8c-.4 0-.6-.3-.6-.7Z" />
			<path fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" d="M17.6 11.2 19.4 22" />
		</>
	),
	[DiscoveryType.ShadowPassenger]: <path fill="currentColor" fillRule="evenodd" d="M2.5 5.6Q12 2 21.5 5.6V21h-4V9.4h-11V21h-4ZM12 11.6a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 1 0 0-3.4Zm-2.8 6c0-1.4 1.3-2.1 2.8-2.1s2.8.7 2.8 2.1V21H9.2Z" />,
	[DiscoveryType.BogongMoths]: <path fill="currentColor" d="M12 3.5c.9 0 1.5.8 1.5 1.8l3.2-2.1.5.6-3.1 2.6.2 1.2 6.4 6.6c.6.6.4 1.6-.4 1.8l-5.6 1.4-.8 3.6c-.2.7-1 1.2-1.9 1.2s-1.7-.5-1.9-1.2l-.8-3.6-5.6-1.4c-.8-.2-1-1.2-.4-1.8l6.4-6.6.2-1.2-3.1-2.6.5-.6 3.2 2.1c0-1 .6-1.8 1.5-1.8Z" />,
	[DiscoveryType.BurningAirman]: <path fill="currentColor" fillRule="evenodd" d="M12 2c1 3.5 5.5 5.6 5.5 11a5.5 5.5 0 0 1-11 0c0-2.4 1.1-4.1 2.5-5.3-.1 1.9.7 3.3 1.9 3.8C10.4 8.1 11 5 12 2Zm0 11c-.9 1.2-2 2.3-2 3.8a2 2 0 0 0 4 0c0-1.5-1.1-2.6-2-3.8Z" />,
	[DiscoveryType.Yowie]: (
		<>
			<path fill="currentColor" d="M6 12h11v5.5c0 2.5-2 4.5-4.5 4.5h-2C8 22 6 20 6 17.5Z" />
			<path fill="currentColor" d="M6 12.5V5.2l1-2.2 1 2.2v7.3ZM8.8 12.5V4l1-2.2 1 2.2v8.5ZM11.6 12.5V4.5l1-2.2 1 2.2v8ZM14.6 12.5V6.4l1-2.2 1 2.2v6.1Z" />
			<path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M7 16.4 3.6 12" />
			<path fill="currentColor" d="M2.6 12.6 1.8 9.8l2.4 1.6Z" />
		</>
	),
	[DiscoveryType.Tent]: <path fill="currentColor" fillRule="evenodd" d="M12 3.2 13.1 4.8 22 20v1.5H2V20L10.9 4.8ZM12 9.5 7.4 20h9.2Z" />,
	[DiscoveryType.Wombat]: <path fill="currentColor" fillRule="evenodd" d="M1.8 15.2c.1-1.9 1.4-3.5 3.2-4l.8-1.3c.3-.4.9-.4 1.1.1l.4.8C9.1 8.6 11.6 7.4 14.4 7.4c4.3 0 7.6 3.1 7.6 7.2 0 1.6-.6 2.9-1.5 3.8l.1 1.8c0 .4-.3.7-.7.7h-2.2c-.4 0-.7-.3-.7-.7v-1.1h-6.6l-.1 1.1c0 .4-.3.7-.7.7H7.4c-.4 0-.7-.3-.7-.7l-.1-1.9c-1-.3-1.9-.7-2.6-1.3l-1.8-.4c-.3-.1-.5-.4-.4-.7ZM5.3 12.6a.8.8 0 1 0 0 1.6.8.8 0 1 0 0-1.6Z" />,
	[DiscoveryType.Echidna]: (
		<>
			<path fill="currentColor" d="M1.8 17.6c0-.4.4-.7.8-.6l2.2.4c.8-2.7 3.9-4.6 7.6-4.6 4.2 0 7.6 2.4 7.6 5.6v1l-1.6.2-.4 1.4h-1.8l-.3-1.3H9.7l-.4 1.3H7.5l.1-1.5c-.9-.3-1.7-.8-2.2-1.5l-2.9-.4c-.4-.1-.7-.3-.7-.6Z" />
			<path fill="currentColor" d="M11 12.9 4 10.2l3.4 6.7ZM14 13.1 9.9 6.8l-1.2 7.4ZM16.3 15l.4-7.4-5.3 5.2ZM17 17.9l4.7-5.8-7.4 1.2Z" />
		</>
	),
	[DiscoveryType.Frogmouth]: <path fill="currentColor" fillRule="evenodd" d="M2 9.6C2.6 7.4 4.4 5.9 6.6 5.5c2-.9 4.8-1.3 7.4-1 2.2.3 3.6 1.7 3.8 3.6.3 1.8 0 3.4-.2 4.6.4 2.8.4 5.7 0 8.9h-2.4l-.3-2.4c-1 .5-2.1.7-3.3.6-3.2-.3-5.4-2.6-5.7-5.7-.1-1.2 0-2.3.3-3.2l-3.4.4c-.6.1-.9-.3-.8-.7Zm8.6-3a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 1 0 0-2.2Z" />,
	[DiscoveryType.Boobook]: <path fill="currentColor" fillRule="evenodd" d="M12 1.8c3.9 0 6.5 2.5 6.5 5.9 0 1.2-.3 2.2-.8 3 .9 1.4 1.3 3 1.1 4.7-.2 1.7-1.1 3.1-2.5 4h-1.9v1.4h-1.2v-1.4h-.5v2.8h-1.4v-2.8h-.5v1.4H9.6v-1.4H7.7c-1.4-.9-2.3-2.3-2.5-4-.2-1.7.2-3.3 1.1-4.7-.5-.8-.8-1.8-.8-3 0-3.4 2.6-5.9 6.5-5.9ZM9.1 5.5a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 1 0 0-3.8ZM14.9 5.5a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 1 0 0-3.8ZM12 8.8l-.9 1.5.9 1.6.9-1.6ZM9.1 6.6a.8.8 0 1 1 0 1.6.8.8 0 1 1 0-1.6ZM14.9 6.6a.8.8 0 1 1 0 1.6.8.8 0 1 1 0-1.6Z" />,
	[DiscoveryType.Lyrebird]: (
		<>
			<path fill="currentColor" d="M3.4 15.6c0-1.5 1-2.7 2.4-2.9l.6-1.5.7 1.5c1.7.3 3.1 1.5 3.9 3.1l2.2.6c.8 1.5.2 3-1.4 3.5-1.5.5-3.4.3-4.8-.4l.3 2.9H6l-.5-3.4c-1.2-.7-2.1-1.9-2.1-3.4Zm0-.6-1.6.5 1.7.5Z" />
			<g fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
				<path d="M11.8 17.2C9.6 12.6 9.6 6.6 12.6 2.6c.4 1.4 0 2.6-.9 3.4" />
				<path d="M12.6 17.4c4.4-1.6 7.6-5.6 8.4-11.2-1.2.6-1.8 1.8-1.8 3" />
				<path d="M12.2 17c.2-4 1.4-7.8 3.6-10.6M12.4 17.2c1.8-2.8 4-5 6.4-6.4" />
			</g>
		</>
	),
	[DiscoveryType.SugarGlider]: <path fill="currentColor" d="M12 2c1.3 0 2.3.9 2.3 2.1l1.5-1.5.4 2.2c-.4.6-.9 1-1.5 1.3l.5 2.2 5.8-1.4c.5-.1.9.4.6.9l-3.6 4.8c.3 1.8.1 3.4-.6 4.7l1.3 3.1c.2.4-.2.9-.6.8l-3.6-1.6-1.5.8-.5 3.6h-1.4l-.5-3.6-1.5-.8-3.6 1.6c-.4.1-.8-.4-.6-.8l1.3-3.1c-.7-1.3-.9-2.9-.6-4.7L2.6 7.8c-.3-.5.1-1 .6-.9l5.8 1.4.5-2.2c-.6-.3-1.1-.7-1.5-1.3l.4-2.2 1.5 1.5C9.7 2.9 10.7 2 12 2Z" />,
	[DiscoveryType.Cockatoo]: <path fill="currentColor" d="M9.6 2.4c1.4.9 2.4 2.1 2.8 3.4l.6-2.6c.9 1.3 1.2 2.8 1 4.2l1.6-1.3c.4 1.6 0 3.2-1 4.4 1.9 1.4 3.2 3.8 3.4 6.5l.3 3.6 1.9 1.8h-6.3l-.6-1.8c-2.6-.4-4.6-2.6-4.8-5.3L6.2 13.8c-1.3-.3-2-1.6-1.6-2.8l.9-2.8c.4-1.1 1.4-1.8 2.5-1.8h.5C8.7 5 8.6 3.6 9.6 2.4Z" />,
	[DiscoveryType.RedBellyBlackSnake]: (
		<>
			<path fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" d="M2.4 20.6c2.6.2 4-1.2 4-3.4s1.4-3.6 4-3.6 4-1.4 4-3.6S15.8 6.4 18 6.4" />
			<path fill="currentColor" d="M16.6 4.6c1.5-.9 3.6-.9 5 .2.6.5.6 1.4 0 1.9-1.4 1.1-3.5 1.1-5 .2Z" />
		</>
	),
	[DiscoveryType.Emu]: (
		<>
			<path fill="currentColor" fillRule="evenodd" d="M2.8 13.6C2.7 10 5.3 7.6 8.6 7.6c2.2 0 4 .6 5.2 1.6.8-1.8 1.4-3.8 1.7-5.5.2-1.3 1.1-2.1 2.2-2.1.8 0 1.4.4 1.7 1l2.2.7-2.2.7c-.4.5-1 .9-1.8 1.1-.3 1.9-.5 3.9-.6 5.7-.2 2.2-1.5 3.8-3.9 4.4-2.7.7-6.5.7-8.5.1-1-.4-1.7-1-1.8-1.7Zm14.9-11a.6.6 0 1 0 0 1.2.6.6 0 1 0 0-1.2Z" />
			<path fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" d="M8.6 15.6 7.7 21.5H5.7M12 15.4l1.4 6.1h2" />
		</>
	),
	[DiscoveryType.CrimsonRosella]: (
		<>
			<path fill="currentColor" fillRule="evenodd" d="M6.4 6.2C6.6 3.5 8.7 1.6 11.4 1.6c2.6 0 4.4 1.5 5.2 4 1 3.2 1.1 6.6.2 9.8l-1.2 7h-2.4l-.8-6.6c-3.3-.2-5.6-2.7-5.6-6 0-.4 0-.7.1-1-.5.6-.9 1.2-1.1 1.9-.7-1.6-.6-3.4.6-4.5ZM8.4 5.6c.7 1.5 2.5 1.5 3.2 0l-.7-.3c-.4.8-1.4.8-1.8 0Z" />
			<path fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" d="M3 17.4h8.2M17.6 17.4H21" />
		</>
	),
	[DiscoveryType.GardenOrbWeaver]: (
		<>
			<path fill="currentColor" d="M12 5.2c2.6 0 4.4 2 4.4 4.6 0 2.1-1.1 4-2.6 5.3.5.4.8 1 .8 1.6 0 1.4-1.1 2.5-2.6 2.5s-2.6-1.1-2.6-2.5c0-.6.3-1.2.8-1.6-1.5-1.3-2.6-3.2-2.6-5.3 0-2.6 1.8-4.6 4.4-4.6Z" />
			<path fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" d="M12 5.2V1.4M9.6 15.2 5.4 11.4 4.2 4.6M14.4 15.2l4.2-3.8 1.2-6.8M9.4 15.9l-4.8-1.2-2.8.9M14.6 15.9l4.8-1.2 2.8.9M9.4 16.8 5.6 18l-1.8 3.4M14.6 16.8l3.8 1.2 1.8 3.4M10.1 18.2l-2 1.8.2 2.8M13.9 18.2l2 1.8-.2 2.8" />
		</>
	),
	[DiscoveryType.Music]: <path fill="currentColor" d={musicNotePath} />,
};

export function DiscoveryIcon({ type, size = 15 }: DiscoveryIconProps): ReactNode {
	return (
		<svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">
			{shapes[type]}
		</svg>
	);
}
