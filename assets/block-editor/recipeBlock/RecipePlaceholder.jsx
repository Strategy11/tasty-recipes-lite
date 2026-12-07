import { __ } from '@wordpress/i18n';
import { RecipeIcon } from '../icons';
import { BlockPlaceholder } from './BlockPlaceholder';

const getRecipeOptions = () =>
	( window.tastyRecipesBlockEditor?.recipeIds || [] ).map( item => ( {
		label: item.label,
		value: String( item.value ),
	} ) );

export const RecipePlaceholder = ( { handleModalClose, setAttributes } ) => (
	<BlockPlaceholder
		handleModalClose={ handleModalClose }
		setAttributes={ setAttributes }
		icon={ RecipeIcon }
		toolbarClassName="components-edit-tasty-recipe-button"
		embedOptions={ getRecipeOptions() }
		entryPoint="block_placeholder"
		labels={ {
			toolbar: __( 'Create Tasty Recipe', 'tasty-recipes-lite' ),
			heading: __( 'Tasty Recipes', 'tasty-recipes-lite' ),
			subtitle: __( 'Add a recipe card to this post.', 'tasty-recipes-lite' ),
			create: __( 'Create new recipe', 'tasty-recipes-lite' ),
			embed: __( 'Embed existing recipe', 'tasty-recipes-lite' ),
			embedLabel: __( 'Embed recipe', 'tasty-recipes-lite' ),
			embedPlaceholder: __( 'Select existing recipe', 'tasty-recipes-lite' ),
		} }
	/>
);
