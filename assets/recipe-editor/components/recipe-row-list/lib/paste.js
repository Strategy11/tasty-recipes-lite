export const stripItemPrefix = value =>
	String( value || '' )
		.trim()
		.replace( /^\d{1,3}[.)]\s+/, '' )
		// Dash and colon markers only when no number follows, so quantity
		// ranges such as "1 - 2 tsp chili flakes" keep their lower bound.
		.replace( /^\d{1,3}\s*[:\-–—]\s+(?!\d)/, '' )
		.replace( /^[-*+•›·◦▪●]\s+/, '' )
		.replace( /^step\s*\d{1,3}\s*[.:\-–—]?\s*/i, '' )
		.trim();

const parsePasteLines = text => {
	if ( ! text ) {
		return [];
	}

	const parts = [];

	text.split( /\r?\n/ ).forEach( line => {
		const trimmed = String( line || '' ).trim();

		if ( ! trimmed ) {
			return;
		}

		const item = stripItemPrefix( trimmed );

		if ( item ) {
			parts.push( {
				text: item,
				type: 'item',
			} );
		}
	} );

	return parts;
};

const isBoldElement = el => {
	if ( ! el ) {
		return false;
	}

	if ( el.matches( 'b,strong' ) ) {
		return true;
	}

	return /font-weight:\s*(bold|[6-9]00)/i.test(
		el.getAttribute( 'style' ) || ''
	);
};

const collapseWhitespace = value =>
	String( value || '' ).replaceAll( /\s+/g, ' ' ).trim();

const BLOCK_SELECTOR = 'h1,h2,h3,h4,h5,h6,p,li,div,td,th';
const HIDDEN_SELECTOR = 'script,style,noscript,template';

const isElement = node => node.nodeType === window.Node.ELEMENT_NODE;

const containsBlock = node =>
	isElement( node ) &&
	( node.matches( BLOCK_SELECTOR ) || !! node.querySelector( BLOCK_SELECTOR ) );

// Leaf blocks read as a whole. A block holding other blocks ("Make the
// sauce:<ul>…</ul>") keeps its own text as runs between the nested blocks.
const collectTextRuns = ( parent, owner, runs ) => {
	let nodes = [];

	const flush = () => {
		if ( owner && nodes.length ) {
			const container = parent.ownerDocument.createElement( 'div' );
			nodes.forEach( node => container.append( node.cloneNode( true ) ) );
			runs.push( { el: owner, container } );
		}
		nodes = [];
	};

	Array.from( parent.childNodes ).forEach( node => {
		if ( ! containsBlock( node ) ) {
			nodes.push( node );
			return;
		}

		flush();

		if ( ! node.matches( BLOCK_SELECTOR ) ) {
			collectTextRuns( node, owner, runs );
			return;
		}

		if ( node.querySelector( BLOCK_SELECTOR ) ) {
			collectTextRuns( node, node, runs );
			return;
		}

		runs.push( { el: node, container: node } );
	} );

	flush();

	return runs;
};

export const extractClipboardBlocks = ( html, { splitLineBreaks = false } = {} ) => {
	if ( ! html ) {
		return null;
	}

	try {
		const doc = new window.DOMParser().parseFromString( html, 'text/html' );

		doc.querySelectorAll( HIDDEN_SELECTOR ).forEach( el => el.remove() );

		const runs = collectTextRuns( doc.body, null, [] );

		if ( ! runs.length ) {
			return null;
		}

		const blocks = [];

		runs.forEach( ( { el, container } ) => {
			const headingLevel = /^H[1-6]$/.test( el.tagName )
				? Number( el.tagName.slice( 1 ) )
				: 0;
			const boldTexts = Array.from(
				container.querySelectorAll( 'b,strong,[style*="font-weight"]' )
			)
				.filter( isBoldElement )
				.map( bold => collapseWhitespace( bold.textContent ) );
			const list = el.closest( 'ul,ol' );
			let parts = [ container.textContent ];

			if ( splitLineBreaks && container.querySelector( 'br' ) ) {
				const copy = container.cloneNode( true );
				copy.querySelectorAll( 'br' ).forEach( br =>
					br.replaceWith( '\n' )
				);
				parts = copy.textContent.split( '\n' );
			}

			parts.forEach( part => {
				const text = collapseWhitespace( part );

				if ( ! text ) {
					return;
				}

				blocks.push( {
					text,
					isHeading:
						headingLevel > 0 ||
						( text.length <= 60 && boldTexts.includes( text ) ),
					headingLevel,
					isListItem: !! el.closest( 'li' ),
					isOrdered: !! list && 'OL' === list.tagName,
				} );
			} );
		} );

		return blocks.length ? blocks : null;
	} catch ( error ) {
		return null;
	}
};

const parsePasteHtml = html => {
	const blocks = extractClipboardBlocks( html );

	if ( ! blocks ) {
		return null;
	}

	const filtered = blocks
		.map( block =>
			block.isHeading
				? {
					text: block.text.replace( /:\s*$/, '' ),
					type: 'heading',
				}
				: {
					text: stripItemPrefix( block.text ),
					type: 'item',
				}
		)
		.filter( part => part.text );

	return filtered.length ? filtered : null;
};

export const parseClipboardParts = ( text, html ) => {
	const textParts = parsePasteLines( text );
	const htmlParts = parsePasteHtml( html );

	// Prefer HTML when it found real structure; otherwise use newline split.
	if ( ! htmlParts || ( htmlParts.length <= 1 && textParts.length > 1 ) ) {
		return textParts;
	}

	return htmlParts;
};
