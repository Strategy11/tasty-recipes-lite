import { useEffect, useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { readRecipePhoto } from './lib/read-photo';
import { trackUsage } from '../../track';

export const usePhotoReading = ( { ai, recipeType, onText } ) => {
	const [ reading, setReading ] = useState( null );
	const controllerRef = useRef( null );
	const previewRef = useRef( '' );

	const revokePreview = () => {
		if ( previewRef.current ) {
			// eslint-disable-next-line compat/compat
			URL.revokeObjectURL( previewRef.current );
			previewRef.current = '';
		}
	};

	const clearPreview = () => {
		revokePreview();
		setReading( null );
	};

	// Only the outcome is sent, never the photo or what was read from it.
	const trackRead = ( success, errorCode = '' ) =>
		trackUsage( 'recipe_photo_read', {
			success,
			error_code: errorCode,
			recipe_type: recipeType,
		} );

	const start = async file => {
		controllerRef.current?.abort();
		const controller = new window.AbortController();
		controllerRef.current = controller;

		revokePreview();
		// eslint-disable-next-line compat/compat
		previewRef.current = URL.createObjectURL( file );
		setReading( { preview: previewRef.current, error: '' } );

		try {
			const text = await readRecipePhoto( file, {
				ai,
				recipeType,
				signal: controller.signal,
			} );

			trackRead( true );
			clearPreview();
			onText( text );
		} catch ( error ) {
			if ( controller.signal.aborted ) {
				return;
			}

			trackRead( false, error?.code || 'unknown' );
			setReading( current => ( {
				...current,
				error:
					error?.message ||
					__( 'We couldn’t read that photo. Please try again.', 'tasty-recipes-lite' ),
			} ) );
		}
	};

	const cancel = () => {
		if ( reading && ! reading.error ) {
			trackRead( false, 'cancelled' );
		}
		controllerRef.current?.abort();
		clearPreview();
	};

	useEffect( () => () => {
		controllerRef.current?.abort();
		revokePreview();
	}, [] );

	return { reading, start, cancel };
};
