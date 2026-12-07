import { useRef } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Icon } from '@wordpress/icons';
import classNames from 'classnames';
import { CameraIcon, ClipboardIcon, MagicIcon } from '../icons';
import { PHOTO_TYPES } from '../recipe-parser/lib/photo-types';

export const getQuickCreateLabels = labels => ( {
	paste: __( 'Paste a recipe', 'tasty-recipes-lite' ),
	upload: __( 'Upload a written recipe', 'tasty-recipes-lite' ),
	describe: __( 'Describe a recipe', 'tasty-recipes-lite' ),
	...labels,
} );

const QuickCreateItem = ( {
	icon,
	title,
	info,
	isDisabled = false,
	setupUrl = '',
	onClick,
} ) => (
	<div
		className={ classNames( 'tasty-recipes-quick-create__item', {
			'is-disabled': isDisabled,
		} ) }
	>
		<button
			type="button"
			className="tasty-recipes-quick-create__action"
			disabled={ isDisabled }
			onClick={ onClick }
		>
			<Icon icon={ icon } width={ 24 } height={ 24 } />
			<span className="tasty-recipes-quick-create__text">
				<span className="tasty-recipes-quick-create__title">
					{ title }
				</span>
				<span className="tasty-recipes-quick-create__info">
					{ info }
				</span>
			</span>
		</button>
		{ isDisabled && setupUrl && (
			<a
				className="tasty-recipes-quick-create__setup"
				href={ setupUrl }
				target="_blank"
				rel="noreferrer noopener"
			>
				{ __( 'Set up', 'tasty-recipes-lite' ) }
			</a>
		) }
	</div>
);

export const usePhotoPicker = ( onPhoto, label ) => {
	const inputRef = useRef( null );

	const input = (
		<input
			ref={ inputRef }
			type="file"
			accept={ PHOTO_TYPES }
			hidden
			aria-label={ label }
			onChange={ event => {
				const photo = event.target.files?.[ 0 ];
				event.target.value = '';

				if ( photo ) {
					onPhoto( photo );
				}
			} }
		/>
	);

	return { input, open: () => inputRef.current?.click() };
};

export const QuickCreateItems = ( { ai: aiConfig, labels, onSelect } ) => {
	const itemLabels = getQuickCreateLabels( labels );
	const ai = aiConfig || window.tastyRecipesRecipeEditorData?.ai || {};
	const isAiReady = Boolean( ai.ready );
	const aiInfo = ai.settingsUrl
		? __( 'Needs an AI provider', 'tasty-recipes-lite' )
		: __( 'Ask an admin to connect an AI provider', 'tasty-recipes-lite' );
	const items = [
		{
			option: 'paste',
			icon: ClipboardIcon,
			info: __( 'We sort it into the right fields', 'tasty-recipes-lite' ),
		},
		{
			option: 'upload',
			icon: CameraIcon,
			info: __( 'Handwritten or printed photo', 'tasty-recipes-lite' ),
			needsAi: true,
		},
		{
			option: 'describe',
			icon: MagicIcon,
			info: __( 'AI writes it for you', 'tasty-recipes-lite' ),
			needsAi: true,
		},
	];

	return items.map( ( { option, icon, info, needsAi } ) => {
		const isDisabled = needsAi && ! isAiReady;

		return (
			<QuickCreateItem
				key={ option }
				icon={ icon }
				title={ itemLabels[ option ] }
				info={ isDisabled ? aiInfo : info }
				isDisabled={ isDisabled }
				setupUrl={ needsAi ? ai.settingsUrl : '' }
				onClick={ () => onSelect( option ) }
			/>
		);
	} );
};
