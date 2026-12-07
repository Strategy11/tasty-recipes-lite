import { useEffect, useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { usePhotoPicker } from './QuickCreateItems';
import { usePhotoReading } from '../recipe-parser';

const EMPTY_PREFILL = { text: '', source: 'typed' };

export const scrollToTop = () =>
	document
		.querySelector( '.tasty-recipes-modal-container .tasty-recipes-frame-content' )
		?.scrollTo( 0, 0 );

export const useQuickCreate = ( {
	ai,
	recipeType,
	initialView,
	initialPhoto,
	entryPoint,
	setView,
	fillFromPhoto,
} ) => {
	const [ aiMode, setAiMode ] = useState(
		'describe' === initialView ? 'describe' : null
	);
	const [ pastePrefill, setPastePrefill ] = useState( EMPTY_PREFILL );
	// A ref, so a photo read that ends after a re-render reports where it began.
	const pasteEntryPointRef = useRef( entryPoint );

	const showPastePanel = prefill => {
		setPastePrefill( prefill );
		setView( 'paste' );
	};

	const handlePhotoText = text => {
		if ( ! fillFromPhoto( text ) ) {
			showPastePanel( { text, source: 'photo' } );
		}
	};

	const photoReading = usePhotoReading( {
		ai,
		recipeType,
		onText: handlePhotoText,
	} );

	const photoPicker = usePhotoPicker( photo => {
		pasteEntryPointRef.current = 'modal_header';
		setAiMode( null );
		scrollToTop();
		photoReading.start( photo );
	}, __( 'Recipe photo', 'tasty-recipes-lite' ) );

	useEffect( () => {
		if ( initialPhoto ) {
			photoReading.start( initialPhoto );
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	const openAi = mode => {
		setAiMode( mode );
		scrollToTop();
	};

	const actions = {
		paste: () => {
			pasteEntryPointRef.current = 'modal_header';
			setAiMode( null );
			showPastePanel( EMPTY_PREFILL );
		},
		upload: photoPicker.open,
		describe: () => openAi( 'describe' ),
	};

	return {
		aiMode,
		pastePrefill,
		getPasteEntryPoint: () => pasteEntryPointRef.current,
		photoReading,
		photoPicker,
		isReadingPhoto: Boolean(
			photoReading.reading && ! photoReading.reading.error
		),
		selectQuickCreate: option => actions[ option ](),
		toggleQuickEdit: () => openAi( aiMode ? null : 'update' ),
		closeAi: () => setAiMode( null ),
	};
};
