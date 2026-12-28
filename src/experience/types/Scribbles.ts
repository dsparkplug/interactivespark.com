// The parts of a scribbly gum moth larva's track, in the order it bores them (Horak et al. 2012, Ogmograptis racemosa).
export enum ScribbleStage {
	// A few long, loose zigzags, wider in their second half.
	Early = "early",
	// The longest swing of all, which the regular zigzag stays within.
	LongLoop = "longLoop",
	Zigzag = "zigzag",
	FirstTurn = "firstTurn",
	// Back into the zigzag, which doubles its width.
	Return = "return",
	SecondTurn = "secondTurn",
}

export interface ScribblePoint {
	x: number;
	y: number;
	halfWidth: number;
	stage: ScribbleStage;
}

// Track widths in millimetres, at life size. The zigzag is bored at half of its doubled width.
export interface ScribbleWidths {
	early: number;
	doubled: number;
}
