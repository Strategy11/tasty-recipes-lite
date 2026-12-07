import { Button, Dropdown, NavigableMenu } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Icon } from '@wordpress/icons';
import { MagicIcon } from '../../recipe-editor/components/icons';
import {
	getQuickCreateLabels,
	QuickCreateItems,
	usePhotoPicker,
} from '../../recipe-editor/components/quick-create/QuickCreateItems';

export const QuickCreate = ( { openEditor, entryPoint, labels } ) => {
	const photoPicker = usePhotoPicker(
		photo => openEditor( { photo, entryPoint } ),
		getQuickCreateLabels( labels ).upload
	);

	const handleSelect = ( option, onClose ) => {
		if ( 'upload' === option ) {
			photoPicker.open();
		} else {
			openEditor( { initialView: option, entryPoint } );
		}
		onClose();
	};

	return (
		<>
			<Dropdown
				className="tasty-recipes-quick-create"
				contentClassName="tasty-recipes-quick-create__popover"
				// Focus the menu, not its first item, so no item looks selected on open.
				popoverProps={ { placement: 'bottom-start', focusOnMount: true } }
				renderToggle={ ( { isOpen, onToggle } ) => (
					<Button
						className="tasty-recipes-quick-create__toggle"
						icon={ <Icon icon={ MagicIcon } width={ 20 } height={ 20 } /> }
						aria-expanded={ isOpen }
						isPressed={ isOpen }
						onClick={ onToggle }
					>
						{ __( 'Quick create', 'tasty-recipes-lite' ) }
					</Button>
				) }
				renderContent={ ( { onClose } ) => (
					<NavigableMenu
						className="tasty-recipes-quick-create__menu"
						aria-label={ __( 'Quick create', 'tasty-recipes-lite' ) }
					>
						<QuickCreateItems
							labels={ labels }
							ai={ window.tastyRecipesRecipeEditorData?.ai || {} }
							onSelect={ option => handleSelect( option, onClose ) }
						/>
					</NavigableMenu>
				) }
			/>
			{ photoPicker.input }
		</>
	);
};
