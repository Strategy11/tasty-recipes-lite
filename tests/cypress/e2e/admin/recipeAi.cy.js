describe( 'Recipe AI', () => {
	const aiRoute = ( name ) =>
		new RegExp( `tasty-recipes(/|%2F)v1(/|%2F)ai(/|%2F)${ name }` );

	const providers = [
		{
			id: 'openai',
			label: 'OpenAI',
			credentialsUrl: 'https://platform.openai.com/api-keys',
			hasConstantKey: false,
		},
		{
			id: 'anthropic',
			label: 'Anthropic',
			credentialsUrl: 'https://platform.claude.com/settings/keys',
			hasConstantKey: false,
		},
	];

	const connectedStatus = {
		provider: 'openai',
		model: 'gpt-4o',
		modelLabel: 'gpt-4o',
		modelIsAuto: false,
		recommended: '',
		connected: true,
		needsReconnect: false,
		keySource: 'database',
		keyHint: '0000',
		canEncrypt: true,
		providers,
	};

	const disconnectedStatus = {
		...connectedStatus,
		provider: '',
		model: '',
		modelLabel: '',
		connected: false,
		keySource: '',
		keyHint: '',
	};

	const models = [
		{ id: 'gpt-4.1', label: 'gpt-4.1' },
		{ id: 'gpt-4o', label: 'gpt-4o' },
	];

	// Stores an encrypted fake key so the editor offers the AI features. Every
	// request that would reach the provider is stubbed with cy.intercept.
	const seedConnection = () =>
		cy.wpDevEval( `
			$key = \\Tasty_Recipes\\AI\\Vault::encrypt( 'sk-cypress-fake-key-0000', 'tasty_recipes_ai_connection|openai' );
			update_option( 'tasty_recipes_ai_connection', array(
				'provider'   => 'openai',
				'model_auto' => false,
				'key'        => $key,
				'key_hint'   => '0000',
			), false );
			update_option( 'tasty_recipes_ai_model', 'gpt-4o' );
			set_transient( 'tasty_recipes_ai_models', json_decode( '${ JSON.stringify( models ) }', true ), HOUR_IN_SECONDS );
		` );

	const clearConnection = () =>
		cy.wpDevEval( `
			delete_option( 'tasty_recipes_ai_connection' );
			delete_option( 'tasty_recipes_ai_model' );
			delete_transient( 'tasty_recipes_ai_models' );
		` );

	const stubTracking = () =>
		cy.window().then( ( win ) => {
			win.tastyRecipesTrackEvent = cy.stub().as( 'track' );
		} );

	const trackedEvents = () =>
		cy
			.get( '@track' )
			.then( ( stub ) => stub.getCalls().map( ( call ) => call.args ) );

	const openPasteFromBlock = () => {
		cy.visit( '/wp-admin/post-new.php' );
		cy.closeWelcomeGuide();
		cy.insertBlock( 'wp-tasty/tasty-recipe', 'Tasty Recipe' );
		stubTracking();

		cy.getBlockEditor()
			.find( '.tasty-recipes-block-placeholder-buttons', {
				timeout: 10_000,
			} )
			.contains( 'button', 'Quick create' )
			.click();
		cy.contains(
			'.tasty-recipes-quick-create__menu button',
			'Paste a recipe'
		).click();

		cy.get( '.tasty-recipes-paste-panel', { timeout: 10_000 } ).should(
			'be.visible'
		);
	};

	const openCreateModal = () => {
		cy.visit( '/wp-admin/edit.php?post_type=tasty_recipe' );
		stubTracking();
		cy.get(
			'#tasty-create-recipe, .tasty-recipes-empty-actions .tasty-button-primary',
			{ timeout: 10_000 }
		)
			.first()
			.click();
		cy.get( '.tasty-recipes-frame-content input#title' ).should(
			'be.visible'
		);
	};

	const openBlockPlaceholder = () => {
		cy.visit( '/wp-admin/post-new.php' );
		cy.closeWelcomeGuide();
		cy.insertBlock( 'wp-tasty/tasty-recipe', 'Tasty Recipe' );
		stubTracking();
	};

	const uploadPhotoFromBlock = () => {
		openBlockPlaceholder();
		cy.getBlockEditor()
			.find( '.tasty-recipes-block-placeholder-buttons input[type="file"]', {
				timeout: 10_000,
			} )
			.selectFile( 'tests/data/canola.jpg', { force: true } );
	};

	const settingsUrl = '/wp-admin/admin.php?page=tasty-recipes&tab=settings';

	// Overrides the connection status the settings page boots with. The
	// localized `var` assignment runs through this setter.
	const visitSettings = ( statusOverrides = null ) =>
		cy.visit( settingsUrl, {
			onBeforeLoad( win ) {
				if ( ! statusOverrides ) {
					return;
				}

				let settings;
				Object.defineProperty( win, 'tastyRecipesSettings', {
					configurable: true,
					get: () => settings,
					set: ( value ) => {
						settings = {
							...value,
							aiConnection: {
								...value.aiConnection,
								...statusOverrides,
							},
						};
					},
				} );
			},
		} );

	// The connected view loads the model list on mount.
	const stubModels = ( status = connectedStatus ) =>
		cy
			.intercept( 'GET', aiRoute( 'models' ), {
				statusCode: 200,
				body: { status, models },
			} )
			.as( 'models' );

	// The editor reads this object when the modal or Quick create menu opens.
	const setEditorAi = ( overrides ) =>
		cy.window().then( ( win ) => {
			Object.assign( win.tastyRecipesRecipeEditorData.ai, overrides );
		} );

	const openQuickCreateInBlock = () => {
		cy.getBlockEditor()
			.contains(
				'.tasty-recipes-block-placeholder-buttons button',
				'Quick create',
				{ timeout: 10_000 }
			)
			.click();
	};

	const openQuickCreateInModal = () =>
		cy.contains( '.tasty-recipes-quick-action', 'Quick create' ).click();

	const modalPhotoInput = () =>
		cy.get(
			'.tasty-recipes-frame-content form input[type="file"][accept*="image/"]'
		);

	// Stops the hidden file input from opening the native file dialog.
	const stubPhotoDialog = () =>
		modalPhotoInput().then( ( $input ) => {
			cy.stub( $input[ 0 ], 'click' ).as( 'pickPhoto' );
		} );

	const openEditModal = ( title ) => {
		cy.visit( '/wp-admin/edit.php?post_type=tasty_recipe' );
		stubTracking();
		cy.contains( '.wp-list-table td', title, { timeout: 10_000 } )
			.closest( 'tr' )
			.find( '.row-actions .tasty-recipes-edit-recipe' )
			.click( { force: true } );
		cy.get( '.tasty-recipes-frame-content input#title' ).should(
			'have.value',
			title
		);
	};

	const closeModal = () =>
		cy.get( '.tasty-recipes-modal-close' ).click( { force: true } );

	before( () => {
		cy.loginCached();
		cy.deleteAllTastyRecipes();
	} );

	beforeEach( () => {
		cy.loginCached();
		cy.viewport( 1280, 800 );
	} );

	after( () => {
		clearConnection();
		cy.deleteAllTastyRecipes();
	} );

	describe( 'without a connection', () => {
		before( () => {
			clearConnection();
		} );

		it( 'should point to settings instead of reading photos', () => {
			openBlockPlaceholder();
			cy.getBlockEditor()
				.contains( '.tasty-recipes-block-placeholder-buttons button', 'Quick create', {
					timeout: 10_000,
				} )
				.click();

			cy.contains( '.tasty-recipes-quick-create__action', 'Upload a written recipe' ).should( 'be.disabled' );
			cy.contains( '.tasty-recipes-quick-create__action', 'Describe a recipe' ).should( 'be.disabled' );
			cy.get( '.tasty-recipes-quick-create__setup' )
				.should( 'have.length', 2 )
				.first()
				.should( 'have.attr', 'href' )
				.and( 'contain', 'tab=settings' );
		} );

		it( 'should only offer pasting from Quick create', () => {
			openCreateModal();

			cy.contains( '.tasty-recipes-quick-action', 'Quick create' ).click();
			cy.contains( '.tasty-recipes-quick-create__action', 'Paste a recipe' ).should( 'be.enabled' );
			cy.contains( '.tasty-recipes-quick-create__action', 'Upload a written recipe' ).should( 'be.disabled' );
			cy.contains( '.tasty-recipes-quick-create__action', 'Describe a recipe' ).should( 'be.disabled' );
			cy.get( '.tasty-recipes-quick-create__setup' ).should( 'have.length', 2 );

			cy.get( '.tasty-recipes-modal-close' ).click( { force: true } );
		} );

		it( 'should connect, test and disconnect a provider in settings', () => {
			// apiFetch sends DELETE as POST with a method override header.
			cy.intercept( 'POST', aiRoute( 'connection' ), ( req ) => {
				if ( 'DELETE' === req.headers[ 'x-http-method-override' ] ) {
					req.alias = 'disconnect';
					req.reply( { statusCode: 200, body: disconnectedStatus } );
					return;
				}

				req.alias = 'connect';
				req.reply( {
					statusCode: 200,
					body: { status: connectedStatus, models },
				} );
			} );
			cy.intercept( 'GET', aiRoute( 'models' ), {
				statusCode: 200,
				body: { status: connectedStatus, models },
			} ).as( 'models' );
			cy.intercept( 'POST', aiRoute( 'test' ), {
				statusCode: 200,
				body: { success: true, durationMs: 1200 },
			} ).as( 'testConnection' );

			cy.visit( '/wp-admin/admin.php?page=tasty-recipes&tab=settings' );
			stubTracking();

			cy.get( 'input#tasty-recipes-ai-api-key', { timeout: 10_000 } )
				.scrollIntoView()
				.type( 'sk-cypress-typed-key-1234' );
			cy.contains( 'button', /^Connect$/ ).click();

			cy.wait( '@connect' )
				.its( 'request.body' )
				.should( 'deep.equal', {
					provider: 'openai',
					api_key: 'sk-cypress-typed-key-1234',
				} );
			cy.get( '.tasty-recipes-ai-connected-badge' ).should( 'contain', 'Connected' );
			cy.get( '.tasty-recipes-ai-connected-key' ).should( 'contain', '0000' );
			cy.get( 'input#tasty-recipes-ai-api-key' ).should( 'not.exist' );

			cy.contains( 'button', 'Test Connection' ).click();
			cy.wait( '@testConnection' );
			cy.get( '.tasty-recipes-ai-notice' ).should( 'contain', '1.2s' );

			cy.get( '.tasty-recipes-ai-disconnect' ).click();
			cy.wait( '@disconnect' );
			cy.get( 'input#tasty-recipes-ai-api-key' ).should( 'have.value', '' );

			trackedEvents().then( ( events ) => {
				expect( events.map( ( [ , props ] ) => props.action ) ).to.deep.equal( [
					'connect',
					'test',
					'disconnect',
				] );
				events.forEach( ( [ name, props ] ) => {
					expect( name ).to.equal( 'ai_connection_action' );
					expect( props.success ).to.equal( true );
					expect( JSON.stringify( props ) ).not.to.contain( 'sk-cypress' );
				} );
			} );
		} );

		it( 'should show a provider error when connecting fails', () => {
			cy.intercept( 'POST', aiRoute( 'connection' ), {
				statusCode: 400,
				body: {
					code: 'tasty_recipes_ai_invalid_key',
					message: 'OpenAI did not accept this API key.',
					data: { status: 400 },
				},
			} ).as( 'connect' );

			cy.visit( '/wp-admin/admin.php?page=tasty-recipes&tab=settings' );
			stubTracking();

			cy.get( 'input#tasty-recipes-ai-api-key', { timeout: 10_000 } )
				.scrollIntoView()
				.type( 'sk-cypress-bad-key-1234' );
			cy.contains( 'button', /^Connect$/ ).click();
			cy.wait( '@connect' );

			cy.get( '.tasty-recipes-ai-error' ).should(
				'contain',
				'did not accept this API key'
			);
			cy.get( '@track' ).should(
				'have.been.calledWithMatch',
				'ai_connection_action',
				{
					action: 'connect',
					success: false,
					error_code: 'tasty_recipes_ai_invalid_key',
				}
			);
		} );
	} );

	describe( 'without a connection, extra states', () => {
		before( () => {
			clearConnection();
		} );

		it( 'should ask non-admins to have an admin connect a provider', () => {
			openCreateModal();
			setEditorAi( { settingsUrl: '' } );
			openQuickCreateInModal();

			cy.contains(
				'.tasty-recipes-quick-create__item',
				'Describe a recipe'
			).should( 'contain', 'Ask an admin to connect an AI provider' );
			cy.get( '.tasty-recipes-quick-create__setup' ).should( 'not.exist' );

			closeModal();
		} );

		it( 'should not offer Quick edit when editing without a connection', () => {
			cy.createTastyRecipe( { title: 'No AI Edit Recipe' } );
			openEditModal( 'No AI Edit Recipe' );

			cy.get( '.tasty-recipes-quick-action' ).should( 'not.exist' );

			closeModal();
		} );

		it( 'should connect another provider by pressing Enter in the key field', () => {
			const anthropicStatus = {
				...connectedStatus,
				provider: 'anthropic',
				model: 'claude-haiku',
				modelLabel: 'claude-haiku',
			};

			cy.intercept( 'POST', aiRoute( 'connection' ), {
				statusCode: 200,
				body: { status: anthropicStatus, models },
			} ).as( 'connect' );
			stubModels( anthropicStatus );

			visitSettings();
			stubTracking();

			cy.get( '#tasty-recipes-ai-provider .tasty-react-select__control', {
				timeout: 10_000,
			} )
				.scrollIntoView()
				.click();
			cy.contains( '.tasty-react-select__option', 'Anthropic' ).click();

			cy.contains( '.tasty-recipes-ai-key-link', 'Get your Anthropic API key' )
				.should( 'have.attr', 'href', 'https://platform.claude.com/settings/keys' );

			cy.get( 'input#tasty-recipes-ai-api-key' ).type( 'short' );
			cy.contains( 'button', /^Connect$/ ).should( 'be.disabled' );

			cy.get( 'input#tasty-recipes-ai-api-key' ).type( '-enough-key{enter}' );
			cy.wait( '@connect' )
				.its( 'request.body' )
				.should( 'deep.equal', {
					provider: 'anthropic',
					api_key: 'short-enough-key',
				} );
			cy.get( '.tasty-recipes-ai-connected-name' ).should( 'have.text', 'Anthropic' );
		} );

		it( 'should connect with a key from wp-config.php', () => {
			cy.intercept( 'POST', aiRoute( 'connection' ), {
				statusCode: 200,
				body: {
					status: { ...connectedStatus, keySource: 'constant', keyHint: '' },
					models,
				},
			} ).as( 'connect' );
			stubModels( { ...connectedStatus, keySource: 'constant', keyHint: '' } );

			visitSettings( {
				providers: providers.map( ( item ) => ( {
					...item,
					hasConstantKey: 'openai' === item.id,
				} ) ),
			} );

			cy.contains( 'set in wp-config.php', { timeout: 10_000 } ).should( 'be.visible' );
			cy.get( 'input#tasty-recipes-ai-api-key' ).should( 'not.exist' );
			cy.get( '.tasty-recipes-ai-key-link' ).should( 'not.exist' );

			cy.contains( 'button', /^Connect$/ ).should( 'be.enabled' ).click();
			cy.wait( '@connect' )
				.its( 'request.body' )
				.should( 'deep.equal', { provider: 'openai', api_key: '' } );
			cy.get( '.tasty-recipes-ai-connected-key' ).should(
				'contain',
				'Key from wp-config.php'
			);
		} );

		it( 'should ask to reconnect when the saved key can’t be read', () => {
			visitSettings( { needsReconnect: true } );

			cy.get( '.tasty-recipes-ai-error', { timeout: 10_000 } ).should(
				'contain',
				'can no longer be read'
			);
			cy.get( 'input#tasty-recipes-ai-api-key' ).should( 'be.enabled' );
		} );

		it( 'should block connecting when the server can’t encrypt keys', () => {
			visitSettings( { canEncrypt: false } );

			cy.get( '.tasty-recipes-ai-error', { timeout: 10_000 } ).should(
				'contain',
				'can’t encrypt API keys'
			);
			cy.get( 'input#tasty-recipes-ai-api-key' ).should( 'be.disabled' );
			cy.contains( 'button', /^Connect$/ ).should( 'be.disabled' );
		} );
	} );

	describe( 'model settings', () => {
		it( 'should change the model and mark the recommended one', () => {
			const status = { ...connectedStatus, recommended: 'gpt-4.1' };

			stubModels( status );
			cy.intercept( 'POST', aiRoute( 'model' ), {
				statusCode: 200,
				body: { ...status, model: 'gpt-4.1', modelLabel: 'gpt-4.1' },
			} ).as( 'saveModel' );

			visitSettings( status );
			stubTracking();
			cy.wait( '@models' );

			cy.get( '.tasty-recipes-ai-model-name' ).should( 'have.text', 'gpt-4o' );
			cy.contains( 'AI features in Tasty Recipes will use this model.' ).should(
				'be.visible'
			);

			cy.get( 'button[aria-label="Edit AI model"]' ).click();
			cy.get( '.tasty-recipes-ai-model-select .tasty-react-select__control' ).click();
			cy.contains( '.tasty-react-select__option', 'gpt-4.1 (Recommended)' ).click();

			cy.wait( '@saveModel' )
				.its( 'request.body' )
				.should( 'deep.equal', { model: 'gpt-4.1' } );
			cy.get( '.tasty-recipes-ai-model-name' ).should(
				'have.text',
				'gpt-4.1 (Recommended)'
			);
			cy.get( '@track' ).should( 'have.been.calledWithMatch', 'ai_connection_action', {
				action: 'model',
				success: true,
			} );
		} );

		it( 'should ask for a model when none is saved', () => {
			const status = { ...connectedStatus, model: '', modelLabel: '' };

			stubModels( status );
			visitSettings( status );
			cy.wait( '@models' );

			cy.contains( 'Choose the model AI features should use.' ).should( 'be.visible' );
			cy.get( '.tasty-recipes-ai-model-select' ).should( 'be.visible' );
			cy.contains( 'button', 'Test Connection' ).should( 'be.disabled' );
		} );

		it( 'should not show the model hint for an automatic model', () => {
			const status = { ...connectedStatus, modelIsAuto: true };

			stubModels( status );
			visitSettings( status );
			cy.wait( '@models' );

			cy.get( '.tasty-recipes-ai-model-name' ).should( 'have.text', 'gpt-4o' );
			cy.contains( 'AI features in Tasty Recipes will use this model.' ).should(
				'not.exist'
			);
		} );
	} );

	describe( 'with a connection', () => {
		before( () => {
			seedConnection();
		} );

		it( 'should fill the form from a recipe photo', () => {
			cy.intercept( 'POST', aiRoute( 'recipe-from-image' ), {
				statusCode: 200,
				body: {
					text: 'Lemon Pancakes\n\nIngredients\n1 cup flour\n2 eggs\n\nInstructions\n1. Whisk everything together.\n2. Cook on a hot griddle.',
				},
			} ).as( 'photo' );

			uploadPhotoFromBlock();
			cy.wait( '@photo' ).then( ( { request } ) => {
				expect( request.headers[ 'content-type' ] ).to.contain(
					'multipart/form-data'
				);
			} );

			cy.get( '.tasty-recipes-paste-panel' ).should( 'not.exist' );
			cy.get( '.tasty-recipes-paste-notice' ).should( 'be.visible' );
			cy.get( 'input#title' ).should( 'have.value', 'Lemon Pancakes' );
			cy.get( '.tasty-recipes-row-list[data-mode="ingredients"]' )
				.siblings( 'input[name="ingredients"]' )
				.should( 'have.value', '<ul><li>1 cup flour</li><li>2 eggs</li></ul>' );

			cy.get( '@track' ).should( 'have.been.calledWithMatch', 'recipe_photo_read', {
				success: true,
				recipe_type: 'recipe',
			} );
			cy.get( '@track' ).should( 'have.been.calledWithMatch', 'recipe_paste_parsed', {
				source: 'photo',
				entry_point: 'block_placeholder',
				recipe_type: 'recipe',
			} );
			closeModal();
		} );

		it( 'should show the error above the form when a photo can’t be read', () => {
			cy.intercept( 'POST', aiRoute( 'recipe-from-image' ), {
				statusCode: 422,
				body: {
					code: 'tasty_recipes_ai_no_recipe',
					message: 'We couldn’t find a recipe in that photo.',
					data: { status: 422 },
				},
			} ).as( 'photo' );

			uploadPhotoFromBlock();
			cy.get( '.tasty-recipes-photo-notice' ).should( 'contain', 'Reading your recipe' );
			cy.wait( '@photo' );

			cy.get( '.tasty-recipes-photo-notice.is-error' ).should(
				'contain',
				'couldn’t find a recipe in that photo'
			);
			cy.contains( '.tasty-recipes-photo-notice button', 'Try another photo' ).should( 'be.visible' );
			cy.get( 'input#title' ).should( 'be.visible' );
			cy.get( '@track' ).should( 'have.been.calledWithMatch', 'recipe_photo_read', {
				success: false,
				error_code: 'tasty_recipes_ai_no_recipe',
			} );

			cy.get( '.tasty-recipes-photo-notice__close' ).click();
			cy.get( '.tasty-recipes-photo-notice' ).should( 'not.exist' );
			closeModal();
		} );

		it( 'should update the recipe from a prompt and undo it', () => {
			cy.intercept( 'POST', aiRoute( 'recipe-assist' ), {
				statusCode: 200,
				body: { fields: { title: 'Vegan Chili', yield: '8 servings' } },
			} ).as( 'assist' );

			openCreateModal();
			cy.get( 'input#title' ).type( 'Chili' );

			cy.contains( '.tasty-recipes-quick-action', 'Quick create' ).click();
			cy.contains( '.tasty-recipes-quick-create__action', 'Describe a recipe' ).click();
			cy.get( '.tasty-recipes-ai-assist__input' ).type( 'Make it vegan' );
			cy.contains( '.tasty-recipes-ai-assist button', 'Generate' ).click();

			cy.wait( '@assist' )
				.its( 'request.body' )
				.then( ( body ) => {
					expect( body.request ).to.equal( 'Make it vegan' );
					expect( body.recipe.title ).to.equal( 'Chili' );
					expect( body.fields ).to.include( 'title' );
					expect( body.fields ).not.to.include( 'calories' );
				} );

			cy.get( '.tasty-recipes-ai-assist' ).should( 'not.exist' );
			cy.get( '.tasty-recipes-paste-notice' ).should( 'contain', 'Updated 2 fields.' );
			cy.get( 'input#title' ).should( 'have.value', 'Vegan Chili' );
			cy.get( '#tasty-recipes-recipe-yield' ).should( 'have.value', '8 servings' );

			cy.contains( '.tasty-recipes-paste-notice button', 'Undo' ).click();
			cy.get( 'input#title' ).should( 'have.value', 'Chili' );

			cy.get( '@track' ).should( 'have.been.calledWithMatch', 'recipe_ai_assist_used', {
				success: true,
				fields_changed: 2,
			} );
			cy.get( '@track' ).should( 'have.been.calledWithMatch', 'recipe_ai_assist_undone', {
				fields_filled: 2,
			} );
			cy.get( '@track' ).should( 'not.have.been.calledWith', 'recipe_paste_undone' );

			cy.get( '.tasty-recipes-modal-close' ).click( { force: true } );
		} );

		it( 'should keep the assistant open and show the error when it can’t help', () => {
			cy.intercept( 'POST', aiRoute( 'recipe-assist' ), {
				statusCode: 422,
				body: {
					code: 'tasty_recipes_ai_off_topic',
					message: 'The AI can only help with recipes and cooking.',
					data: { status: 422 },
				},
			} ).as( 'assist' );

			openCreateModal();
			cy.contains( '.tasty-recipes-quick-action', 'Quick create' ).click();
			cy.contains( '.tasty-recipes-quick-create__action', 'Describe a recipe' ).click();
			cy.get( '.tasty-recipes-ai-assist__input' ).type( 'Write me a poem' );
			cy.contains( '.tasty-recipes-ai-assist button', 'Generate' ).click();
			cy.wait( '@assist' );

			cy.get( '.tasty-recipes-ai-assist__error' ).should(
				'contain',
				'only help with recipes'
			);
			cy.get( '.tasty-recipes-paste-notice' ).should( 'not.exist' );
			cy.get( '@track' ).should( 'have.been.calledWithMatch', 'recipe_ai_assist_used', {
				success: false,
				error_code: 'tasty_recipes_ai_off_topic',
			} );

			cy.get( '.tasty-recipes-modal-close' ).click( { force: true } );
		} );
	} );

	describe( 'with a connection, more flows', () => {
		const recipeText =
			'Lemon Pancakes\n\nIngredients\n1 cup flour\n\nInstructions\n1. Cook it.';

		before( () => {
			seedConnection();
		} );

		it( 'should read a photo picked from the modal header', () => {
			cy.intercept( 'POST', aiRoute( 'recipe-from-image' ), {
				statusCode: 200,
				body: { text: recipeText },
			} ).as( 'photo' );

			openCreateModal();
			stubPhotoDialog();
			openQuickCreateInModal();
			cy.contains( '.tasty-recipes-quick-create__action', 'Upload a written recipe' ).click();
			cy.get( '@pickPhoto' ).should( 'have.been.calledOnce' );
			cy.get( '.tasty-recipes-quick-create__menu' ).should( 'not.exist' );

			modalPhotoInput().selectFile( 'tests/data/canola.jpg', { force: true } );
			cy.wait( '@photo' );

			cy.get( 'input#title' ).should( 'have.value', 'Lemon Pancakes' );
			cy.get( '@track' ).should( 'have.been.calledWithMatch', 'recipe_paste_parsed', {
				source: 'photo',
				entry_point: 'modal_header',
			} );

			closeModal();
		} );

		it( 'should disable Quick create while reading and cancel the read', () => {
			cy.intercept( 'POST', aiRoute( 'recipe-from-image' ), {
				delay: 5000,
				statusCode: 200,
				body: { text: recipeText },
			} ).as( 'photo' );

			openCreateModal();
			cy.get( 'input#title' ).type( 'Untouched' );
			modalPhotoInput().selectFile( 'tests/data/canola.jpg', { force: true } );

			cy.get( '.tasty-recipes-photo-notice' ).should(
				'contain',
				'Reading your recipe with gpt-4o'
			);
			cy.get( '.tasty-recipes-photo-notice__preview' ).should( 'be.visible' );
			cy.get( '.tasty-recipes-quick-action' ).should( 'be.disabled' );

			cy.contains( '.tasty-recipes-photo-notice button', 'Cancel' ).click();

			cy.get( '.tasty-recipes-photo-notice' ).should( 'not.exist' );
			cy.get( '.tasty-recipes-quick-action' ).should( 'be.enabled' );
			cy.get( 'input#title' ).should( 'have.value', 'Untouched' );
			cy.get( '@track' ).should( 'have.been.calledWithMatch', 'recipe_photo_read', {
				success: false,
				error_code: 'cancelled',
			} );

			closeModal();
		} );

		it( 'should try another photo after an error', () => {
			cy.intercept( 'POST', aiRoute( 'recipe-from-image' ), {
				times: 1,
				statusCode: 422,
				body: {
					code: 'tasty_recipes_ai_no_recipe',
					message: 'We couldn’t find a recipe in that photo.',
					data: { status: 422 },
				},
			} ).as( 'badPhoto' );

			openCreateModal();
			stubPhotoDialog();
			modalPhotoInput().selectFile( 'tests/data/canola.jpg', { force: true } );
			cy.wait( '@badPhoto' );

			cy.contains( '.tasty-recipes-photo-notice button', 'Try another photo' ).click();
			cy.get( '@pickPhoto' ).should( 'have.been.calledOnce' );

			cy.intercept( 'POST', aiRoute( 'recipe-from-image' ), {
				statusCode: 200,
				body: { text: recipeText },
			} ).as( 'goodPhoto' );
			modalPhotoInput().selectFile( 'tests/data/canola.jpg', { force: true } );
			cy.wait( '@goodPhoto' );

			cy.get( '.tasty-recipes-photo-notice' ).should( 'not.exist' );
			cy.get( 'input#title' ).should( 'have.value', 'Lemon Pancakes' );

			closeModal();
		} );

		it( 'should open the paste panel with the text when a photo has no recipe fields', () => {
			cy.intercept( 'POST', aiRoute( 'recipe-from-image' ), {
				statusCode: 200,
				body: { text: 'Nutrition Facts\nAmount per serving' },
			} ).as( 'photo' );

			uploadPhotoFromBlock();
			cy.wait( '@photo' );

			cy.get( '.tasty-recipes-paste-panel__input' ).should(
				'contain.value',
				'Nutrition Facts'
			);
			cy.get( '.tasty-recipes-paste-panel__error' ).should( 'be.visible' );
			cy.get( '@track' ).should( 'have.been.calledWithMatch', 'recipe_paste_empty', {
				source: 'photo',
			} );

			cy.contains( '.tasty-recipes-paste-panel button', 'Cancel' ).click();
			closeModal();
		} );

		it( 'should reject a file that isn’t a photo without sending it', () => {
			cy.intercept( 'POST', aiRoute( 'recipe-from-image' ) ).as( 'photo' );

			openBlockPlaceholder();
			cy.getBlockEditor()
				.find( '.tasty-recipes-block-placeholder-buttons input[type="file"]', {
					timeout: 10_000,
				} )
				.selectFile(
					{
						contents: Cypress.Buffer.from( 'not a photo' ),
						fileName: 'recipe.txt',
						mimeType: 'text/plain',
					},
					{ force: true }
				);

			cy.get( '.tasty-recipes-photo-notice.is-error' ).should(
				'contain',
				'Upload a JPG, PNG, WebP or HEIC photo'
			);
			cy.get( '@track' ).should( 'have.been.calledWithMatch', 'recipe_photo_read', {
				success: false,
				error_code: 'bad_type',
			} );
			cy.get( '@photo.all' ).should( 'have.length', 0 );

			closeModal();
		} );

		it( 'should reject a photo over the upload limit without sending it', () => {
			cy.intercept( 'POST', aiRoute( 'recipe-from-image' ) ).as( 'photo' );

			openBlockPlaceholder();
			setEditorAi( { maxUploadSize: 10, maxUploadLabel: '10 B' } );
			cy.getBlockEditor()
				.find( '.tasty-recipes-block-placeholder-buttons input[type="file"]', {
					timeout: 10_000,
				} )
				.selectFile( 'tests/data/canola.jpg', { force: true } );

			cy.get( '.tasty-recipes-photo-notice.is-error' ).should(
				'contain',
				'Upload one under 10 B'
			);
			cy.get( '@track' ).should( 'have.been.calledWithMatch', 'recipe_photo_read', {
				success: false,
				error_code: 'too_large',
			} );
			cy.get( '@photo.all' ).should( 'have.length', 0 );

			closeModal();
		} );

		it( 'should describe a recipe from the block placeholder', () => {
			cy.intercept( 'POST', aiRoute( 'recipe-assist' ), {
				statusCode: 200,
				body: { fields: { title: 'Lemon Chicken' } },
			} ).as( 'assist' );

			openBlockPlaceholder();
			openQuickCreateInBlock();
			cy.contains( '.tasty-recipes-quick-create__menu button', 'Describe a recipe' ).click();

			cy.get( '.tasty-recipes-ai-assist__input', { timeout: 10_000 } ).should(
				'have.attr',
				'aria-label',
				'Describe the recipe to write'
			);
			cy.get( '.tasty-recipes-ai-assist__input' ).type( 'A one-pan lemon chicken' );
			cy.contains( '.tasty-recipes-ai-assist button', 'Generate' ).click();
			cy.wait( '@assist' );

			cy.get( 'input#title' ).should( 'have.value', 'Lemon Chicken' );
			cy.get( '.tasty-recipes-paste-notice' ).should( 'contain', 'Updated 1 field.' );

			closeModal();
		} );

		it( 'should update an existing recipe from Quick edit', () => {
			cy.intercept( 'POST', aiRoute( 'recipe-assist' ), {
				statusCode: 200,
				body: { fields: { title: 'Quick Edit Vegan Chili' } },
			} ).as( 'assist' );
			cy.createTastyRecipe( { title: 'Quick Edit Chili' } );
			openEditModal( 'Quick Edit Chili' );

			cy.contains( '.tasty-recipes-quick-action', 'Quick edit' ).click();
			cy.get( '.tasty-recipes-ai-assist__input' ).should(
				'have.attr',
				'aria-label',
				'What should the AI change in this recipe?'
			);

			// The header button toggles the panel.
			cy.contains( '.tasty-recipes-quick-action', 'Quick edit' ).click();
			cy.get( '.tasty-recipes-ai-assist' ).should( 'not.exist' );
			cy.contains( '.tasty-recipes-quick-action', 'Quick edit' ).click();

			cy.get( '.tasty-recipes-ai-assist__input' ).type( 'Make it vegan' );
			cy.contains( '.tasty-recipes-ai-assist button', 'Update Recipe' ).click();

			cy.wait( '@assist' )
				.its( 'request.body.recipe.title' )
				.should( 'equal', 'Quick Edit Chili' );
			cy.get( 'input#title' ).should( 'have.value', 'Quick Edit Vegan Chili' );
			cy.get( '.tasty-recipes-paste-notice' ).should( 'contain', 'Updated 1 field.' );

			closeModal();
		} );

		it( 'should ignore fields the form doesn’t offer', () => {
			cy.intercept( 'POST', aiRoute( 'recipe-assist' ), {
				statusCode: 200,
				body: { fields: { calories: '200', not_a_field: 'x' } },
			} ).as( 'assist' );

			openCreateModal();
			openQuickCreateInModal();
			cy.contains( '.tasty-recipes-quick-create__action', 'Describe a recipe' ).click();
			cy.get( '.tasty-recipes-ai-assist__input' ).type( 'Add nutrition' );
			cy.contains( '.tasty-recipes-ai-assist button', 'Generate' ).click();
			cy.wait( '@assist' );

			cy.get( '.tasty-recipes-paste-notice' ).should( 'contain', 'Updated 0 fields.' );
			cy.get( '.tasty-recipes-paste-notice__undo' ).should( 'not.exist' );
			cy.get( '@track' ).should( 'have.been.calledWithMatch', 'recipe_ai_assist_used', {
				success: true,
				fields_changed: 0,
			} );

			closeModal();
		} );

		it( 'should submit on Enter and close on Cancel or Escape without closing the modal', () => {
			cy.intercept( 'POST', aiRoute( 'recipe-assist' ), {
				statusCode: 200,
				body: { fields: { title: 'Spicy Chili' } },
			} ).as( 'assist' );

			openCreateModal();
			openQuickCreateInModal();
			cy.contains( '.tasty-recipes-quick-create__action', 'Describe a recipe' ).click();
			cy.contains( '.tasty-recipes-ai-assist button', 'Cancel' ).click();
			cy.get( '.tasty-recipes-ai-assist' ).should( 'not.exist' );

			openQuickCreateInModal();
			cy.contains( '.tasty-recipes-quick-create__action', 'Describe a recipe' ).click();
			cy.get( '.tasty-recipes-ai-assist__input' ).trigger( 'keydown', { key: 'Escape' } );
			cy.get( '.tasty-recipes-ai-assist' ).should( 'not.exist' );
			cy.get( '.tasty-recipes-modal' ).should( 'be.visible' );

			openQuickCreateInModal();
			cy.contains( '.tasty-recipes-quick-create__action', 'Describe a recipe' ).click();
			cy.get( '.tasty-recipes-ai-assist__input' ).type( 'Make it spicy{enter}' );
			cy.wait( '@assist' );
			cy.get( 'input#title' ).should( 'have.value', 'Spicy Chili' );

			closeModal();
		} );

		it( 'should move through the Quick create menu with the keyboard', () => {
			openCreateModal();
			openQuickCreateInModal();

			cy.get( '.tasty-recipes-quick-action__menu' ).should( 'have.focus' );
			cy.get( '.tasty-recipes-quick-action__menu' ).trigger( 'keydown', { key: 'ArrowDown' } );
			cy.focused().should( 'contain', 'Paste a recipe' );
			cy.get( '.tasty-recipes-quick-action__menu' ).trigger( 'keydown', { key: 'ArrowUp' } );
			cy.focused().should( 'contain', 'Describe a recipe' );
			cy.get( '.tasty-recipes-quick-action__menu' ).trigger( 'keydown', { key: 'ArrowDown' } );
			cy.focused().should( 'contain', 'Paste a recipe' );

			cy.get( '.tasty-recipes-quick-action__menu' ).trigger( 'keydown', { key: 'Escape' } );
			cy.get( '.tasty-recipes-quick-action__menu' ).should( 'not.exist' );
			cy.get( '.tasty-recipes-modal' ).should( 'be.visible' );

			closeModal();
		} );
	} );

	describe( 'paste tracking', () => {
		it( 'should track empty results and cancelling', () => {
			openPasteFromBlock();

			// A nutrition panel alone has nothing the Lite form can take.
			cy.get( '.tasty-recipes-paste-panel__input' ).type(
				'Nutrition Facts{enter}Amount per serving'
			);
			cy.contains( '.tasty-recipes-paste-panel button', 'Fill Recipe' ).click();
			cy.get( '.tasty-recipes-paste-panel__error' ).should( 'be.visible' );

			cy.contains( '.tasty-recipes-paste-panel button', 'Cancel' ).click();

			cy.get( '@track' ).should( 'have.been.calledWithMatch', 'recipe_paste_empty', {
				source: 'typed',
				entry_point: 'block_placeholder',
				recipe_type: 'recipe',
			} );
			cy.get( '@track' ).should( 'have.been.calledWithMatch', 'recipe_paste_cancelled', {
				entry_point: 'block_placeholder',
			} );
			// Nothing typed or pasted is ever sent.
			trackedEvents().then( ( events ) => {
				expect( JSON.stringify( events ) ).not.to.contain( 'Amount per serving' );
			} );
		} );
	} );
} );
