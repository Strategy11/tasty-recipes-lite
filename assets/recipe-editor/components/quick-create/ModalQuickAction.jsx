import { useEffect, useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Icon } from '@wordpress/icons';
import classNames from 'classnames';
import { MagicIcon } from '../icons';
import { QuickCreateItems } from './QuickCreateItems';

const getMenuButtons = menu =>
	Array.from( menu?.querySelectorAll( 'button:not(:disabled), a[href]' ) || [] );

const handleMenuKeys = ( event, menu, close ) => {
	if ( 'Escape' === event.key ) {
		event.stopPropagation();
		close();
		return;
	}

	if ( 'ArrowDown' !== event.key && 'ArrowUp' !== event.key ) {
		return;
	}

	event.preventDefault();
	const buttons = getMenuButtons( menu );
	const current = buttons.indexOf( menu.ownerDocument.activeElement );
	const start = -1 === current && 'ArrowUp' === event.key ? 0 : current;
	const step = 'ArrowDown' === event.key ? 1 : -1;

	buttons[ ( start + step + buttons.length ) % buttons.length ]?.focus();
};

const QuickCreateMenu = ( { ai, labels, isDisabled, onSelect } ) => {
	const [ isOpen, setIsOpen ] = useState( false );
	const wrapperRef = useRef( null );
	const menuRef = useRef( null );

	useEffect( () => {
		if ( ! isOpen ) {
			return;
		}

		const menu = menuRef.current;
		const close = () => setIsOpen( false );
		const closeOutside = event => {
			if ( ! wrapperRef.current?.contains( event.target ) ) {
				close();
			}
		};
		const closeOnFocusOut = event => {
			if ( ! wrapperRef.current?.contains( event.relatedTarget ) ) {
				close();
			}
		};
		// Native listeners: the modal closes on Escape from a document
		// listener that React's synthetic events can't stop.
		const handleKeys = event => handleMenuKeys( event, menu, close );

		const wrapper = wrapperRef.current;

		menu?.focus();
		menu?.addEventListener( 'keydown', handleKeys );
		wrapper?.addEventListener( 'focusout', closeOnFocusOut );
		document.addEventListener( 'mousedown', closeOutside );

		return () => {
			menu?.removeEventListener( 'keydown', handleKeys );
			wrapper?.removeEventListener( 'focusout', closeOnFocusOut );
			document.removeEventListener( 'mousedown', closeOutside );
		};
	}, [ isOpen ] );

	return (
		<div className="tasty-recipes-quick-action__wrapper" ref={ wrapperRef }>
			<button
				type="button"
				className={ classNames( 'tasty-recipes-quick-action', {
					'is-active': isOpen,
				} ) }
				aria-expanded={ isOpen }
				aria-haspopup="menu"
				disabled={ isDisabled }
				onClick={ () => setIsOpen( ! isOpen ) }
			>
				<Icon icon={ MagicIcon } width={ 16 } height={ 16 } />
				{ __( 'Quick create', 'tasty-recipes-lite' ) }
			</button>
			{ isOpen && (
				<div
					ref={ menuRef }
					className="tasty-recipes-quick-create__menu tasty-recipes-quick-action__menu"
					role="menu"
					tabIndex={ -1 }
				>
					<QuickCreateItems
						ai={ ai }
						labels={ labels }
						onSelect={ option => {
							setIsOpen( false );
							onSelect( option );
						} }
					/>
				</div>
			) }
		</div>
	);
};

export const ModalQuickAction = ( {
	ai,
	isEditing,
	isDisabled = false,
	isEditOpen,
	labels,
	onSelect,
	onToggleEdit,
} ) => {
	if ( ! isEditing ) {
		return (
			<QuickCreateMenu
				ai={ ai }
				labels={ labels }
				isDisabled={ isDisabled }
				onSelect={ onSelect }
			/>
		);
	}

	return (
		<button
			type="button"
			className={ classNames( 'tasty-recipes-quick-action', {
				'is-active': isEditOpen,
			} ) }
			aria-expanded={ isEditOpen }
			disabled={ isDisabled }
			onClick={ onToggleEdit }
		>
			<Icon icon={ MagicIcon } width={ 16 } height={ 16 } />
			{ __( 'Quick edit', 'tasty-recipes-lite' ) }
		</button>
	);
};
