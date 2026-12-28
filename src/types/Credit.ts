export enum Licence {
	Cc0 = "CC0 1.0",
	CcBy4 = "CC BY 4.0",
}

export interface Credit {
	title: string;
	use: string;
	author: string;
	source: string;
	url: string;
	licence: Licence;
	modified?: string;
}
