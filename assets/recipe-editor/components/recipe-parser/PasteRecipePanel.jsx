import { useEffect, useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { parseRecipeFields } from './lib/parse';
import { detectPasteSource } from './lib/lines';

// Other recipe types can reword the panel through
// `typeSettings.pasteLabels`.
export const getPasteLabels = labels => ( {
	heading: __( 'Paste a recipe', 'tasty-recipes-lite' ),
	help: __(
		'Paste a recipe from Word, Google Docs, a PDF or a web page, and we’ll fill in the matching fields. You can undo it afterwards.',
		'tasty-recipes-lite'
	),
	placeholder: __( 'Paste your recipe here…', 'tasty-recipes-lite' ),
	fill: __( 'Fill Recipe', 'tasty-recipes-lite' ),
	reading: __( 'Reading your recipe…', 'tasty-recipes-lite' ),
	/* translators: %s: AI model name, e.g. Claude Haiku 4.5. */
	readingWith: __( 'Reading your recipe with %s…', 'tasty-recipes-lite' ),
	...labels,
} );

export const PasteRecipePanel = ( {
	sections,
	detailFields,
	labels: customLabels,
	initialText = '',
	initialSource = 'typed',
	onCancel,
	onFill,
	onEmpty = () => {},
} ) => {
	const labels = getPasteLabels( customLabels );
	const [ text, setText ] = useState( initialText );
	const [ clipboard, setClipboard ] = useState( null );
	const [ isEmptyResult, setIsEmptyResult ] = useState(
		Boolean( initialText )
	);
	const textareaRef = useRef( null );

	useEffect( () => {
		textareaRef.current?.focus();
	}, [] );

	const handlePaste = event => {
		const html = event.clipboardData?.getData( 'text/html' ) || '';
		const plain = event.clipboardData?.getData( 'text/plain' ) || '';

		// A second paste appends as plain text; structure only comes from
		// pasting into an empty box.
		if ( text.trim() ) {
			setClipboard( null );
			return;
		}

		if ( ! plain ) {
			return;
		}

		// Keep the HTML for structure (headings, lists); show its plain text.
		event.preventDefault();
		setText( plain );
		setIsEmptyResult( false );
		setClipboard( {
			html,
			text: plain,
			source: detectPasteSource( html ),
		} );
	};

	const fillFrom = ( input, source ) => {
		const { values, stats } = parseRecipeFields( input, source, {
			sections,
			detailFields,
		} );

		if ( ! Object.keys( values ).length ) {
			setIsEmptyResult( true );
			onEmpty( { source } );
			return;
		}

		onFill( values, { stats } );
	};

	const getSource = () => {
		if ( clipboard ) {
			return clipboard.source;
		}

		return initialText && text === initialText ? initialSource : 'typed';
	};

	const handleFill = () => {
		// Once the author edits the pasted text, the clipboard HTML is stale.
		const useHtml = clipboard?.html && clipboard.text === text;

		fillFrom( { html: useHtml ? clipboard.html : '', text }, getSource() );
	};

	return (
		<div className="tasty-recipes-paste-panel">
			<div className="tasty-recipes-paste-panel__header">
				<h3>{ labels.heading }</h3>
				<p>{ labels.help }</p>
			</div>
			<textarea
				ref={ textareaRef }
				className="tasty-recipes-paste-panel__input"
				aria-label={ __( 'Recipe text', 'tasty-recipes-lite' ) }
				placeholder={ labels.placeholder }
				rows={ 14 }
				value={ text }
				onPaste={ handlePaste }
				onChange={ event => {
					setText( event.target.value );
					setIsEmptyResult( false );
				} }
			/>
			{ isEmptyResult && (
				<p className="tasty-recipes-paste-panel__error" role="alert">
					{ __(
						'We couldn’t find any recipe content in that text. Try pasting the full recipe, including the ingredients and instructions.',
						'tasty-recipes-lite'
					) }
				</p>
			) }
			<div className="tasty-recipes-paste-panel__actions">
				<button
					type="button"
					className="tasty-secondary-button"
					onClick={ onCancel }
				>
					{ __( 'Cancel', 'tasty-recipes-lite' ) }
				</button>
				<button
					type="button"
					className="tasty-button"
					disabled={ ! text.trim() }
					onClick={ handleFill }
				>
					{ labels.fill }
				</button>
			</div>
		</div>
	);
};
