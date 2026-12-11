/**
 * A milestone notice: one at a time, dismissed for good.
 */
import { speak } from '@wordpress/a11y';
import apiFetch from '@wordpress/api-fetch';
import { Button } from '@wordpress/components';
import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { close } from '@wordpress/icons';

import { ProBadge } from './panels/setup';

/**
 * The notice.
 *
 * @param {Object}      props           Props.
 * @param {Object|null} props.milestone { id, title, text, action, tone, pro }.
 * @return {Element|null} Notice.
 */
export default function Milestone( { milestone } ) {
	const [ gone, setGone ] = useState( false );

	if ( ! milestone || gone ) {
		return null;
	}

	const dismiss = () => {
		setGone( true );
		speak( __( 'Milestone dismissed.', 'modal-kit' ) );
		apiFetch( {
			path: `/modal-kit/v1/dashboard/milestones/${ milestone.id }`,
			method: 'DELETE',
		} ).catch( () => {} );
	};

	return (
		<div
			className={ `modal-kit-milestone-notice is-${ milestone.tone }` }
			role="region"
			aria-label={ __( 'Milestone', 'modal-kit' ) }
		>
			<span
				className="modal-kit-milestone-notice__icon"
				aria-hidden="true"
			>
				<span />
			</span>
			<div className="modal-kit-milestone-notice__text">
				<p className="modal-kit-milestone-notice__title">
					{ milestone.title }
					{ milestone.pro && (
						<>
							{ ' ' }
							<ProBadge />
						</>
					) }
				</p>
				{ milestone.text && <p>{ milestone.text }</p> }
			</div>
			{ milestone.action && (
				<Button
					variant="secondary"
					href={ milestone.action.url }
					__next40pxDefaultSize
				>
					{ milestone.action.label }
				</Button>
			) }
			<Button
				icon={ close }
				label={ __( 'Dismiss this milestone', 'modal-kit' ) }
				onClick={ dismiss }
				size="compact"
			/>
		</div>
	);
}
