import { __, sprintf } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import { PHOTO_TYPES } from './photo-types';

const MAX_DIMENSION = 2000;

const shrinkPhoto = async file => {
	try {
		const bitmap = await window.createImageBitmap( file );
		const scale = Math.min(
			1,
			MAX_DIMENSION / Math.max( bitmap.width, bitmap.height )
		);
		const canvas = document.createElement( 'canvas' );
		canvas.width = Math.round( bitmap.width * scale );
		canvas.height = Math.round( bitmap.height * scale );
		canvas.getContext( '2d' ).drawImage( bitmap, 0, 0, canvas.width, canvas.height );
		bitmap.close?.();

		// eslint-disable-next-line compat/compat
		const blob = await new Promise( resolve =>
			canvas.toBlob( resolve, 'image/jpeg', 0.85 )
		);

		return blob || file;
	} catch ( error ) {
		return file;
	}
};

const photoError = ( code, message ) => Object.assign( new Error( message ), { code } );

export const readRecipePhoto = async ( file, { ai, recipeType, signal } ) => {
	if ( ! PHOTO_TYPES.split( ',' ).includes( file.type ) ) {
		throw photoError(
			'bad_type',
			__( 'Upload a JPG, PNG, WebP or HEIC photo of the recipe.', 'tasty-recipes-lite' )
		);
	}

	const photo = await shrinkPhoto( file );
	const maxUploadSize = Number( ai?.maxUploadSize ) || 0;

	if ( maxUploadSize && photo.size > maxUploadSize ) {
		throw photoError(
			'too_large',
			sprintf(
				/* translators: %s: maximum upload size, such as "8 MB". */
				__(
					'That photo is larger than this site allows. Upload one under %s.',
					'tasty-recipes-lite'
				),
				ai.maxUploadLabel
			)
		);
	}

	const body = new window.FormData();
	body.append( 'image', photo, photo === file ? file.name : 'recipe.jpg' );
	body.append( 'type', recipeType );

	const response = await apiFetch( {
		path: '/tasty-recipes/v1/ai/recipe-from-image',
		method: 'POST',
		body,
		signal,
	} );

	return response.text;
};
