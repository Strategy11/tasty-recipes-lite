import { BlockControls, useBlockProps } from '@wordpress/block-editor';
import {
	ToolbarGroup,
	ToolbarButton,
	Button,
	ComboboxControl,
} from '@wordpress/components';
import { Icon } from '@wordpress/icons';
import { useState } from '@wordpress/element';
import { select } from '@wordpress/data';
import classNames from 'classnames';
import { QuickCreate } from './QuickCreate';

export const BlockPlaceholder = ( {
	handleModalClose,
	setAttributes,
	icon,
	labels,
	className,
	toolbarClassName,
	recipeData = {},
	embedOptions = [],
	entryPoint,
	quickCreateLabels,
} ) => {
	const [ pageState, setPageState ] = useState( 'placeholder' );
	const blockProps = useBlockProps();

	const openEditor = ( options = {} ) => {
		window.tastyRecipesEditorModal.open(
			{
				author_name:
					window.tastyRecipesEditorModalData.defaultAuthorName,
				title: select( 'core/editor' ).getEditedPostAttribute(
					'title'
				),
				diet: '',
				...recipeData,
			},
			handleModalClose,
			options
		);
	};

	const defaultOnClickHandler = () => openEditor();

	return (
		<div { ...blockProps }>
			<BlockControls>
				<ToolbarGroup>
					<ToolbarButton
						className={ toolbarClassName }
						icon="edit"
						label={ labels.toolbar }
						onClick={ defaultOnClickHandler }
					></ToolbarButton>
				</ToolbarGroup>
			</BlockControls>
			<div className={ classNames( 'tasty-recipes-block', className ) }>
				<div className="tasty-recipes-block-placeholder">
					<div className="tasty-recipes-block-placeholder-heading">
						<span className="tasty-recipes-block-placeholder-icon">
							<Icon icon={ icon } width="20" height="24" />
						</span>
						<div>
							<h2>{ labels.heading }</h2>
							<p>{ labels.subtitle }</p>
						</div>
					</div>
					{ pageState === 'placeholder' && (
						<div className="tasty-recipes-block-placeholder-buttons">
							<Button
								variant="primary"
								onClick={ defaultOnClickHandler }
							>
								{ labels.create }
							</Button>
							<QuickCreate
								openEditor={ openEditor }
								entryPoint={ entryPoint }
								labels={ quickCreateLabels }
							/>
							<Button
								variant="tertiary"
								onClick={ () => setPageState( 'embed' ) }
							>
								{ labels.embed }
							</Button>
						</div>
					) }
					{ pageState === 'embed' && (
						<div className="tasty-recipes-block-placeholder-embed">
							<ComboboxControl
								className="tasty-recipes-block-placeholder-select"
								label={ labels.embedLabel }
								placeholder={ labels.embedPlaceholder }
								options={ embedOptions }
								onChange={ id => {
									if ( id ) {
										setAttributes( { id: Number( id ) } );
									}
								} }
							/>
						</div>
					) }
				</div>
			</div>
		</div>
	);
};
