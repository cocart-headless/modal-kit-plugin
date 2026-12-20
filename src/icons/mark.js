/**
 * The Modal Kit mark as the Modal block's icon. The frame takes the color of
 * the text beside it. Drawn for 24 px: every straight edge sits on a whole
 * pixel, so it stays sharp.
 */
import { Rect, SVG } from '@wordpress/primitives';

const mark = (
	<SVG
		xmlns="http://www.w3.org/2000/svg"
		viewBox="0 0 24 24"
		width="24"
		height="24"
		className="modal-kit-mark"
	>
		<Rect
			x="3"
			y="3"
			width="18"
			height="18"
			rx="5"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
		/>
		<Rect
			className="modal-kit-mark__center"
			x="7"
			y="8"
			width="10"
			height="8"
			rx="2"
			fill="#5e45cd"
		/>
	</SVG>
);

export default mark;
