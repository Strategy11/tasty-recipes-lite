import { __ } from '@wordpress/i18n';
import classNames from 'classnames';
import { CloseIcon } from '../icons';

export const PhotoReadingNotice = ( {
	preview,
	message,
	error = '',
	onCancel,
	onRetry,
} ) => (
	<div
		className={ classNames( 'tasty-recipes-photo-notice', {
			'is-error': error,
		} ) }
		role={ error ? 'alert' : 'status' }
		aria-busy={ ! error }
	>
		{ preview && (
			<img className="tasty-recipes-photo-notice__preview" src={ preview } alt="" />
		) }
		<span className="tasty-recipes-photo-notice__message">
			{ error || message }
		</span>
		{ error ? (
			<>
				<button
					type="button"
					className="tasty-secondary-button"
					onClick={ onRetry }
				>
					{ __( 'Try another photo', 'tasty-recipes-lite' ) }
				</button>
				<button
					type="button"
					className="tasty-recipes-photo-notice__close"
					aria-label={ __( 'Dismiss', 'tasty-recipes-lite' ) }
					onClick={ onCancel }
				>
					{ CloseIcon }
				</button>
			</>
		) : (
			<>
				<span className="tasty-recipes-photo-notice__spinner" aria-hidden="true" />
				<button
					type="button"
					className="tasty-secondary-button"
					onClick={ onCancel }
				>
					{ __( 'Cancel', 'tasty-recipes-lite' ) }
				</button>
			</>
		) }
	</div>
);
