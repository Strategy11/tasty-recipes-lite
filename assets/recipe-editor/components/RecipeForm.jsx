import {
	createPortal,
	Fragment,
	useState,
	useMemo,
	useEffect,
	useRef,
} from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { applyFilters } from '@wordpress/hooks';
import classNames from 'classnames';
import { FieldGroup } from './FieldGroup';
import { DescriptionFormatTip } from './DescriptionFormatTip';
import {
	hasUnsupportedRowContent,
	IngredientsList,
	InstructionsList,
} from './recipe-row-list';
import { RichTextarea } from './RichTextarea';
import { AiAssistPanel, updateRecipe } from './ai-assist/AiAssist';
import { ModalQuickAction } from './quick-create/ModalQuickAction';
import { scrollToTop, useQuickCreate } from './quick-create/useQuickCreate';
import { ImageField } from './ImageField';
import {
	getDefaultSections,
	getPasteLabels,
	parseRecipeFields,
	PasteFilledNotice,
	PasteRecipePanel,
	PhotoReadingNotice,
} from './recipe-parser';
import {
	getNutrifoxConfig,
	NutrifoxPanel,
	useLabelActions,
	useNutrifoxConnection,
} from './nutrifox';
import { trackUsage } from '../track';

const DefaultNutritionSource = ( { renderGroup, renderNutrifoxPanel } ) =>
	renderGroup( { beforeFields: renderNutrifoxPanel(), showFields: true } );

const FormatTipField = ( {
	field,
	isFormatTipDismissed,
	isRevealed,
	modifyNonce,
	onDismiss,
	onFocus,
	onValueChange,
} ) => (
	<div className="tasty-recipes-format-tip-field">
		<RichTextarea
			{ ...field }
			bubbleToolbar
			onChange={ value => onValueChange( field.name, value ) }
			onFocus={ onFocus }
		/>
		<DescriptionFormatTip
			isRevealed={ isRevealed }
			initialDismissed={ isFormatTipDismissed }
			onDismiss={ onDismiss }
			modifyNonce={ modifyNonce }
		/>
	</div>
);

export const RecipeForm = ( {
	initialRecipe,
	config,
	initialView = 'form',
	initialPhoto = null,
	entryPoint = 'unknown',
} ) => {
	const defaultRecipeType = config.defaultRecipeType || 'recipe';
	const initialRecipeState = applyFilters(
		'tasty_recipes_recipe_editor_initial_recipe',
		{
			recipe_type: defaultRecipeType,
			...( initialRecipe || {} ),
		},
		config
	);
	const [ recipe, setRecipe ] = useState( initialRecipeState );
	const [ formatTipAnchor, setFormatTipAnchor ] = useState( null );
	const [ isFormatTipDismissed, setIsFormatTipDismissed ] = useState(
		!! config.descriptionFormatTipDismissed
	);
	const classicEditorFieldsRef = useRef( {} );
	const [ view, setView ] = useState(
		'paste' === initialView ? 'paste' : 'form'
	);
	// Rich text, row list and detail fields read their value once on mount,
	// so filling them from a paste remounts them with the new values.
	const [ formRevision, setFormRevision ] = useState( 0 );
	const [ pasteResult, setPasteResult ] = useState( null );
	const isEditing = Boolean( initialRecipe?.id );

	const shouldUseClassicEditor = ( field ) => {
		const decisions = classicEditorFieldsRef.current;
		if ( ! ( field.name in decisions ) ) {
			decisions[ field.name ] = hasUnsupportedRowContent(
				field.initialValue
			);
		}

		return decisions[ field.name ];
	};

	const recipeType = recipe.recipe_type || defaultRecipeType;
	const editorConfig = applyFilters(
		'tasty_recipes_recipe_editor_config',
		config,
		recipeType,
		recipe
	);
	const typeSettings = editorConfig?.typeSettings?.[ recipeType ] || {};
	const attributes = editorConfig.attributes;

	const nutritionAttributes = useMemo( () => {
		const nutritionAttrs = attributes.nutrition;

		return Object.keys( nutritionAttrs )
			.filter( ( key ) => 'nutrifox_id' !== key )
			.reduce( ( obj, key ) => {
				obj[ key ] = nutritionAttrs[ key ];
				return obj;
			}, {} );
	}, [ attributes.nutrition ] );

	const nutrifoxLogoUrl =
		window.tastyRecipesEditorModalData.pluginURL +
		'/assets/images/nutrifox-logo.png';
	const nutrifoxConfig = getNutrifoxConfig();
	const nutrifox = useNutrifoxConnection();
	const NutritionSource = useMemo(
		() =>
			applyFilters(
				'tasty_recipes_recipe_editor_nutrition_source',
				DefaultNutritionSource
			),
		[]
	);

	const handleRecipeChange = ( field, value ) =>
		setRecipe( ( prev ) => ( { ...prev, [ field ]: value } ) );
	const nutrifoxLabel = useLabelActions( {
		restBase: nutrifoxConfig.restBase,
		recipe,
		isConnected: nutrifox.isConnected,
		onChange: handleRecipeChange,
	} );

	const modalTitles = {
		create: __( 'Create Recipe', 'tasty-recipes-lite' ),
		edit: __( 'Edit Recipe', 'tasty-recipes-lite' ),
		...( typeSettings.modalTitles || {} ),
	};
	const buttonLabels = {
		create: __( 'Insert Recipe', 'tasty-recipes-lite' ),
		edit: __( 'Update Recipe', 'tasty-recipes-lite' ),
		...( typeSettings.buttonLabels || {} ),
	};
	const imageLabels = typeSettings.imageLabels || {};
	const titleLabel =
		typeSettings.title?.label ||
		__( 'Recipe Title', 'tasty-recipes-lite' );
	const titlePlaceholder =
		typeSettings.title?.placeholder ||
		__( 'e.g. Lemon Ricotta Pancakes', 'tasty-recipes-lite' );
	const richTextareas = [
		{
			name: 'description',
			label: __( 'Description', 'tasty-recipes-lite' ),
			placeholder: __(
				'Tell us about this recipe…',
				'tasty-recipes-lite'
			),
			initialValue: recipe.description,
			initialVideoSettingsValue: recipe.description_video_settings,
		},
		{
			name: 'ingredients',
			label: __( 'Ingredients', 'tasty-recipes-lite' ),
			placeholder: __(
				'Enter ingredient name or paste the full list to bulk add',
				'tasty-recipes-lite'
			),
			initialValue: recipe.ingredients,
			initialVideoSettingsValue: recipe.ingredients_video_settings,
		},
		{
			name: 'instructions',
			label: __( 'Instructions', 'tasty-recipes-lite' ),
			placeholder: __(
				'Enter instruction description or paste the full list to bulk add',
				'tasty-recipes-lite'
			),
			initialValue: recipe.instructions,
			initialVideoSettingsValue: recipe.instructions_video_settings,
		},
		{
			name: 'notes',
			label: __( 'Notes', 'tasty-recipes-lite' ),
			placeholder: __(
				'Add any tips, substitutions, or storage notes…',
				'tasty-recipes-lite'
			),
			initialValue: recipe.notes,
			initialVideoSettingsValue: recipe.notes_video_settings,
		},
	];
	const richTextareaSettings = richTextareas
		.map( ( field ) => ( {
			...field,
			...( typeSettings.richTextareas?.[ field.name ] || {} ),
		} ) )
		.filter( ( field ) => false !== field.show );
	const descriptionField = richTextareaSettings.find(
		( field ) => 'description' === field.name
	);
	const remainingRichTextareas = richTextareaSettings.filter(
		( field ) => 'description' !== field.name
	);
	const detailsGroupSettings = typeSettings.groups?.details || {};
	const nutritionGroupSettings = typeSettings.groups?.nutrition || {};

	const detailsFields = applyFilters(
		'tasty_recipes_recipe_editor_group_fields',
		detailsGroupSettings.fields || attributes.cooking,
		'details',
		recipe,
		recipeType
	);
	const detailsHeading = applyFilters(
		'tasty_recipes_recipe_editor_group_heading',
		detailsGroupSettings.heading || __( 'Details', 'tasty-recipes-lite' ),
		'details',
		recipe,
		recipeType
	);
	const showDetailsGroup = applyFilters(
		'tasty_recipes_recipe_editor_show_group',
		false !== detailsGroupSettings.show,
		'details',
		recipe,
		recipeType
	);
	const showAdditionalTime =
		false !== detailsGroupSettings.showAdditionalTime;
	const nutritionHeading = applyFilters(
		'tasty_recipes_recipe_editor_group_heading',
		__( 'Nutrition', 'tasty-recipes-lite' ),
		'nutrition',
		recipe,
		recipeType
	);
	const showNutritionGroup = applyFilters(
		'tasty_recipes_recipe_editor_show_group',
		false !== nutritionGroupSettings.show,
		'nutrition',
		recipe,
		recipeType
	);
	const typeSelector = applyFilters(
		'tasty_recipes_recipe_editor_type_selector',
		null,
		{
			recipe,
			recipeType,
			handleRecipeChange,
			editorConfig,
		}
	);

	const visibleFieldNames = richTextareaSettings.map( ( field ) => field.name );
	const fieldLabels = richTextareaSettings.reduce( ( labels, field ) => {
		labels[ field.name ] = field.label;
		return labels;
	}, {} );

	const pasteSections = applyFilters(
		'tasty_recipes_recipe_parser_sections',
		getDefaultSections()
			.filter( ( section ) => visibleFieldNames.includes( section.name ) )
			.map( ( section ) => ( {
				...section,
				label: fieldLabels[ section.name ] || section.label,
				// Extra heading words for this recipe type, from `typeSettings`.
				headings: typeSettings.pasteHeadings?.[ section.name ] || [],
			} ) ),
		recipeType,
		recipe
	);
	// Locked fields aren't shown in the form, so a paste never fills them.
	const pasteDetailFields = Object.fromEntries(
		Object.entries( {
			title: { label: titleLabel },
			...( showDetailsGroup ? detailsFields : {} ),
			video_url: { label: __( 'Video URL', 'tasty-recipes-lite' ) },
			author_name: { label: __( 'Author', 'tasty-recipes-lite' ) },
			...( showNutritionGroup ? nutritionAttributes : {} ),
		} ).filter( ( [ , field ] ) => ! field.is_pro )
	);
	// Text read by the AI never fills nutrition, so it can't make up nutrition facts.
	const aiDetailFields = Object.fromEntries(
		Object.entries( pasteDetailFields ).filter(
			( [ name ] ) => ! ( name in nutritionAttributes )
		)
	);
	// Fills the form with new values in one step that the notice can undo.
	const fillRecipe = ( values, { message = '', origin = 'paste' } = {} ) => {
		const filled = Object.keys( values );
		// Some fields keep their value under another key (Total Time reads
		// `total_time_raw`), so store each value where its field reads it.
		const recipeValues = Object.fromEntries(
			filled.map( ( name ) => [
				pasteDetailFields[ name ]?.object_key || name,
				values[ name ],
			] )
		);

		classicEditorFieldsRef.current = {};
		setPasteResult( {
			count: filled.length,
			message,
			origin,
			previous: filled.length ? recipe : null,
		} );
		setRecipe( { ...recipe, ...recipeValues } );
		setFormRevision( ( revision ) => revision + 1 );
		setView( 'form' );
	};

	const handlePasteFill = ( parsedValues, { stats } ) => {
		const values = applyFilters(
			'tasty_recipes_recipe_parser_result',
			parsedValues,
			recipe,
			recipeType
		);

		trackUsage( 'recipe_paste_parsed', {
			...stats,
			entry_point: quickCreate.getPasteEntryPoint(),
			recipe_type: recipeType,
			fields_filled: Object.keys( values ).length,
		} );

		fillRecipe( values );
	};

	const pasteLabels = getPasteLabels( typeSettings.pasteLabels );

	const aiModelName = editorConfig.ai?.model || editorConfig.ai?.provider;
	const photoReadingMessage = aiModelName
		? sprintf( pasteLabels.readingWith, aiModelName )
		: pasteLabels.reading;

	const fillFromPhoto = ( text ) => {
		const { values, stats } = parseRecipeFields(
			{ html: '', text },
			'photo',
			{ sections: pasteSections, detailFields: aiDetailFields }
		);

		if ( ! Object.keys( values ).length ) {
			handlePasteEmpty( { source: 'photo' } );
			return false;
		}

		handlePasteFill( values, { stats } );
		return true;
	};

	const quickCreate = useQuickCreate( {
		ai: editorConfig.ai,
		recipeType,
		initialView,
		initialPhoto,
		entryPoint,
		setView,
		fillFromPhoto,
	} );
	const { aiMode, photoReading, photoPicker } = quickCreate;
	const isDescribing = 'describe' === aiMode;

	// Only fields this form shows can be changed. Nutrition is left out, so the
	// AI never makes up nutrition facts.
	const aiFieldNames = [
		...visibleFieldNames,
		...Object.keys( pasteDetailFields ),
	].filter( ( name ) => ! ( name in nutritionAttributes ) );
	const canUseAi = Boolean( editorConfig.ai?.ready );
	const updateLabels = {
		label: __(
			'What should the AI change in this recipe?',
			'tasty-recipes-lite'
		),
		placeholder: __(
			'e.g. Make it gluten-free and double the servings',
			'tasty-recipes-lite'
		),
	};
	const describeLabels = {
		label: __( 'Describe the recipe to write', 'tasty-recipes-lite' ),
		placeholder: __(
			'e.g. A one-pan lemon chicken with potatoes for four, ready in under an hour',
			'tasty-recipes-lite'
		),
		...( typeSettings.describeLabels || {} ),
	};

	const handlePasteEmpty = ( { source } ) =>
		trackUsage( 'recipe_paste_empty', {
			source,
			entry_point: quickCreate.getPasteEntryPoint(),
			recipe_type: recipeType,
		} );

	const handlePasteCancel = () => {
		trackUsage( 'recipe_paste_cancelled', {
			entry_point: quickCreate.getPasteEntryPoint(),
			recipe_type: recipeType,
		} );
		setView( 'form' );
	};

	const handleRecipeAiUpdate = async ( request ) => {
		let fields;
		try {
			fields = await updateRecipe(
				request,
				recipe,
				aiFieldNames,
				recipeType
			);
		} catch ( error ) {
			// The panel shows the error; only its code is sent.
			trackUsage( 'recipe_ai_assist_used', {
				success: false,
				error_code: error?.code || 'unknown',
				recipe_type: recipeType,
			} );
			throw error;
		}
		const values = Object.fromEntries(
			Object.entries( fields ).filter( ( [ name ] ) =>
				aiFieldNames.includes( name )
			)
		);
		const count = Object.keys( values ).length;

		trackUsage( 'recipe_ai_assist_used', {
			success: true,
			fields_changed: count,
			recipe_type: recipeType,
		} );

		quickCreate.closeAi();
		fillRecipe( values, {
			origin: 'ai_assist',
			message: sprintf(
				/* translators: %d: number of recipe fields updated. */
				_n(
					'Updated %d field.',
					'Updated %d fields.',
					count,
					'tasty-recipes-lite'
				),
				count
			),
		} );
	};

	const modalHeader = document.querySelector(
		'.tasty-recipes-modal-container .tasty-recipes-frame-title'
	);
	const showQuickAction =
		'form' === view && modalHeader && ( canUseAi || ! isEditing );

	const handlePasteUndo = () => {
		if ( ! pasteResult?.previous ) {
			return;
		}

		trackUsage(
			'ai_assist' === pasteResult.origin
				? 'recipe_ai_assist_undone'
				: 'recipe_paste_undone',
			{
				fields_filled: pasteResult.count,
				recipe_type: recipeType,
			}
		);
		classicEditorFieldsRef.current = {};
		setRecipe( pasteResult.previous );
		setPasteResult( null );
		setFormRevision( ( revision ) => revision + 1 );
	};

	// The modal footer (Cancel / Insert / Update) belongs to the form, so it is
	// hidden while the paste panel is open.
	useEffect( () => {
		const container = document.querySelector(
			'.tasty-recipes-modal-container'
		);

		container?.classList.toggle( 'tasty-recipes-is-pasting', 'paste' === view );

		// Switching views changes the content height; start each at the top.
		scrollToTop();

		return () => {
			container?.classList.remove( 'tasty-recipes-is-pasting' );
		};
	}, [ view ] );

	useEffect( () => {
		const event = new CustomEvent( 'tasty-recipes-editor-labels-update', {
			detail: {
				recipeType,
				modalTitles,
				buttonLabels,
			},
		} );
		document.dispatchEvent( event );
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [
		buttonLabels.create,
		buttonLabels.edit,
		modalTitles.create,
		modalTitles.edit,
		recipeType,
	] );

	return (
		<form
			className={ classNames( 'tasty-framework', {
				'is-pasting-recipe': 'paste' === view,
				'is-reading-photo': quickCreate.isReadingPhoto,
			} ) }
		>
			<input type="hidden" name="id" value={ recipe.id } />
			<input type="hidden" name="recipe_type" value={ recipeType } />
			{ 'paste' === view && (
				<PasteRecipePanel
					sections={ pasteSections }
					detailFields={
						'photo' === quickCreate.pastePrefill.source
							? aiDetailFields
							: pasteDetailFields
					}
					labels={ typeSettings.pasteLabels }
					initialText={ quickCreate.pastePrefill.text }
					initialSource={ quickCreate.pastePrefill.source }
					onCancel={ handlePasteCancel }
					onFill={ handlePasteFill }
					onEmpty={ handlePasteEmpty }
				/>
			) }
			{ showQuickAction &&
				createPortal(
					<ModalQuickAction
						ai={ editorConfig.ai }
						isEditing={ isEditing }
						isDisabled={ quickCreate.isReadingPhoto }
						isEditOpen={ Boolean( aiMode ) }
						labels={ typeSettings.quickCreateLabels }
						onSelect={ quickCreate.selectQuickCreate }
						onToggleEdit={ quickCreate.toggleQuickEdit }
					/>,
					modalHeader
				) }
			{ photoPicker.input }
			{ 'form' === view && photoReading.reading && (
				<PhotoReadingNotice
					preview={ photoReading.reading.preview }
					message={ photoReadingMessage }
					error={ photoReading.reading.error }
					onCancel={ photoReading.cancel }
					onRetry={ photoPicker.open }
				/>
			) }
			{ canUseAi && 'form' === view && aiMode && (
				<AiAssistPanel
					key={ aiMode }
					className="tasty-recipes-ai-assist--recipe"
					{ ...( isDescribing ? describeLabels : updateLabels ) }
					submitLabel={ isDescribing ? '' : buttonLabels.edit }
					maxLength={ 1000 }
					onGenerate={ handleRecipeAiUpdate }
					onClose={ quickCreate.closeAi }
				/>
			) }
			{ 'form' === view && pasteResult && (
				<PasteFilledNotice
					count={ pasteResult.count }
					message={ pasteResult.message }
					onUndo={ handlePasteUndo }
					onDismiss={ () => setPasteResult( null ) }
				/>
			) }
			{ typeSelector }
			<Fragment key={ `fields-${ formRevision }` }>
				<fieldset className="tasty-recipes-title-field">
					<label htmlFor="title">
						{ titleLabel }
					</label>
					<input
						type="text"
						name="title"
						id="title"
						className="regular-text"
						placeholder={ titlePlaceholder }
						value={ recipe.title || '' }
						onChange={ ( e ) =>
							handleRecipeChange( 'title', e.target.value )
						}
					/>
				</fieldset>
				{ descriptionField && (
					<FormatTipField
						field={ descriptionField }
						isFormatTipDismissed={ isFormatTipDismissed }
												isRevealed={ 'description' === formatTipAnchor }
						modifyNonce={ config.modifyNonce }
						onDismiss={ () => setIsFormatTipDismissed( true ) }
						onFocus={ () => setFormatTipAnchor( 'description' ) }
						onValueChange={ handleRecipeChange }
					/>
				) }
				<ImageField
					recipe={ recipe }
					handleRecipeChange={ handleRecipeChange }
					labels={ imageLabels }
				/>
				{ remainingRichTextareas.map( ( field ) => {
					const isNotes = 'notes' === field.name;
					const isIngredients = 'ingredients' === field.name;
					const isInstructions = 'instructions' === field.name;
					const useClassicEditor =
						( isIngredients || isInstructions ) &&
						shouldUseClassicEditor( field );

					// Legacy media/embeds cannot round-trip through the row list —
					// keep the classic TinyMCE field (with video settings) intact.
					if ( useClassicEditor ) {
						return (
							<RichTextarea
								key={ field.name }
								{ ...field }
								onChange={ ( value ) =>
									handleRecipeChange( field.name, value )
								}
							/>
						);
					}

					if ( isIngredients ) {
						return (
							<IngredientsList
								key={ field.name }
								name={ field.name }
								label={ field.label }
								placeholder={ field.placeholder }
								initialValue={ field.initialValue }
								addItemLabel={ field.addItemLabel }
								onChange={ ( value ) =>
									handleRecipeChange( field.name, value )
								}
							/>
						);
					}

					if ( isInstructions ) {
						return (
							<InstructionsList
								key={ field.name }
								name={ field.name }
								label={ field.label }
								placeholder={ field.placeholder }
								initialValue={ field.initialValue }
								onChange={ ( value ) =>
									handleRecipeChange( field.name, value )
								}
							/>
						);
					}

					if ( isNotes ) {
						return (
							<FormatTipField
								key={ field.name }
								field={ field }
								isFormatTipDismissed={ isFormatTipDismissed }
																isRevealed={ 'notes' === formatTipAnchor }
								modifyNonce={ config.modifyNonce }
								onDismiss={ () => setIsFormatTipDismissed( true ) }
								onFocus={ () => setFormatTipAnchor( 'notes' ) }
								onValueChange={ handleRecipeChange }
							/>
						);
					}

					return (
						<RichTextarea
							key={ field.name }
							{ ...field }
							bubbleToolbar
							onChange={ ( value ) =>
								handleRecipeChange( field.name, value )
							}
						/>
					);
				} ) }
				<section className="tasty-recipes-details-section">
					{ showDetailsGroup && (
						<FieldGroup
							className="tasty-recipes-details"
							heading={ detailsHeading }
							fields={ detailsFields }
							initialFieldValues={ recipe }
							onFieldChange={ handleRecipeChange }
							showAdditionalTime={ showAdditionalTime }
							group="details"
							recipe={ recipe }
						/>
					) }
					<FieldGroup
						className="tasty-recipes-video-url"
						fields={ {
							video_url: {
								type: 'url',
								label: __( 'Video URL', 'tasty-recipes-lite' ),
								placeholder: __(
									'youtube.com/watch?v=…',
									'tasty-recipes-lite'
								),
							},
						} }
						initialFieldValues={ recipe }
						onFieldChange={ handleRecipeChange }
						group="video"
						recipe={ recipe }
					/>
					{ editorConfig.after_video_url_markup && (
						<div
							className="tasty-recipes-after-video-url"
							dangerouslySetInnerHTML={ {
								__html: editorConfig.after_video_url_markup,
							} }
						/>
					) }
					<fieldset className="tasty-recipes-author-field">
						<label htmlFor="author_name">
							{ __( 'Author', 'tasty-recipes-lite' ) }
						</label>
						<input
							type="text"
							name="author_name"
							id="author_name"
							className="regular-text"
							value={ recipe.author_name || '' }
							onChange={ ( e ) =>
								handleRecipeChange( 'author_name', e.target.value )
							}
						/>
					</fieldset>
				</section>
				{ showNutritionGroup && (
					<NutritionSource
						// Remounts after a paste or undo, so the source matches the filled values.
						initialRecipe={ recipe }
						fields={ nutritionAttributes }
						isConnected={ nutrifox.isConnected }
						renderNutrifoxPanel={ () => (
							<NutrifoxPanel
								connection={ nutrifox.connection }
								canConnect={ !! nutrifoxConfig.canConnect }
								isConnecting={ nutrifox.isConnecting }
								notice={ nutrifox.notice }
								onConnect={ nutrifox.start }
								trialUrl={ nutrifoxConfig.trialUrl }
								nutrifoxUrl={ nutrifoxConfig.nutrifoxUrl }
								logoUrl={ nutrifoxLogoUrl }
								label={ nutrifoxLabel }
							/>
						) }
						renderGroup={ ( { beforeFields, showFields } ) => (
							<FieldGroup
								className="tasty-recipes-nutrition"
								group="nutrition"
								heading={ nutritionHeading }
								fields={ nutritionAttributes }
								initialFieldValues={ recipe }
								onFieldChange={ handleRecipeChange }
								showFields={ showFields }
								renderBeforeFields={ () => (
									<div className="tasty-recipes-nutrition-source-container">
										{ beforeFields }
									</div>
								) }
								recipe={ recipe }
							/>
						) }
					/>
				) }
			</Fragment>
		</form>
	);
};
