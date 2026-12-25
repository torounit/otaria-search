# Otaria Search

Contributors: Toro_Unit  
Donate link: https://www.paypal.me/torounit  
Tags: search, semantic search, vector search, ai, mariadb  
Requires at least: 7.2  
Tested up to: 7.2  
Stable tag: 0.7.0  
Requires PHP: 8.2  
License: GPLv2 or later  
License URI: https://www.gnu.org/licenses/gpl-2.0.html  

Semantic and hybrid search for WordPress: finds posts by meaning, with embeddings stored in MariaDB's VECTOR column, alongside keyword matches.

## Description

Otaria Search replaces the default WordPress search with semantic search: a search for "cat" also finds posts that only say "kitten" or "feline". By default, the results are combined with the standard keyword search (hybrid search), so exact terms such as product codes and names are still found. The keyword side can also match the names of a post's categories, tags and other public taxonomy terms, when turned on on the settings page.

Embeddings are created through the AI Client embedding API of WordPress 7.2, with any AI provider plugin that supports them, such as AI Provider for OpenAI. They are stored in your site's own MariaDB database, so no external vector database is needed.

GitHub: [https://github.com/torounit/otaria-search](https://github.com/torounit/otaria-search)

### Features

* Indexes posts automatically when they are published, updated or deleted
* Search thresholds per model, with a live preview of the search results and their distances
* Choose which post types are indexed
* Query and document prefixes for models that need them
* WP-CLI command to reindex all posts

### Requirements

* **MariaDB 11.7 or later** (11.8 LTS recommended). MySQL has no `VECTOR` type and is not supported: the plugin shows a notice and WordPress keeps using its standard search.
* WordPress 7.2 or later.
* An AI provider plugin that supports embedding generation.

### External services

To create embeddings, this plugin sends the following to the AI provider configured in WordPress (through the WordPress AI Client):

* The title and text of published posts, when they are indexed
* The search terms entered by visitors, when they search

Password-protected posts are not sent by default. Which service receives the data, and under which terms, depends on the AI provider plugin you use; a provider that runs the model locally keeps it on your own machine.

## Installation

1. Install and activate the plugin. The embeddings table is created on activation.
2. Configure an AI provider plugin that supports embeddings under **Settings > Connectors**.
3. On **Settings > Otaria Search**, select an embedding model and save it.
4. Click **Reindex all posts** to index the existing posts. New and updated posts are indexed automatically.

## Frequently Asked Questions

### What happens when the AI provider is unavailable?

Search falls back to the standard WordPress search, and indexing is retried on the next save or Reindex.

### How do I tune the search results?

In the **Search** section of **Settings > Otaria Search**, set the maximum distance from the search term and the maximum distance behind the best match. Suitable values depend on the model, so use the preview, which lists the search results and their distances as you change the thresholds or turn hybrid search on and off, before saving.

### What happens when I switch to another embedding model?

Embeddings from different models cannot be compared, so run **Reindex all posts** right after saving the new model. This sends all indexed posts to the AI provider again. The search thresholds and prefixes are reset, since they depend on the model.

If the new model has a different number of dimensions, Reindex recreates the embeddings table after you confirm it, which deletes all existing embeddings. Search results are unreliable until the reindex has finished.

### What are the query and document prefixes?

Some embedding models, such as E5 and Nemotron, expect a text in front of search terms and documents (`query: ` and `passage: `) and are less accurate without it. Enter them exactly as your model's documentation says, including trailing spaces. Most models, including OpenAI's, need none. A changed document prefix requires a Reindex.

### Which posts are indexed?

Published posts of the post types selected on the settings page (by default, all public, searchable post types). Password-protected posts are left out unless you change this in the **Indexing** section.

### Can I reindex from the command line?

Yes, with WP-CLI:

```bash
wp otaria-search reindex
wp otaria-search reindex --post-type=post
wp otaria-search reindex --force      # re-embed unchanged posts too
wp otaria-search reindex --batch=100  # posts per batch (default: 50)
```

### What is removed when I delete the plugin?

The embeddings table and all of the plugin's settings.

## Changelog

### 0.7.0

* The model list can be searched by model name, model id or provider, groups the models by provider, and shows each model's id under its name, so models that a provider lists under the same name, such as an alias and its dated version, can be told apart.

### 0.6.0

* Hybrid search can now also find posts by the names of their categories, tags and other public taxonomy terms. Turn it on in the Search section of the settings page.
* The settings page shows the progress of a running Reindex and announces when it has finished.
* The search preview updates as you type and change the settings, follows the unsaved hybrid search setting, and lists the posts in the order the search returns them.
* Force reindex and recreating the table after a dimension change are confirmed in a dialog instead of a checkbox.

### 0.5.3

* Semantic search now works on `/search/` permalinks. Search terms with non-ASCII characters, spaces or symbols reached the embedding and the hybrid keyword search still percent-encoded there.
* Quotes and apostrophes in the search term no longer reach the embedding with backslashes added.

### 0.5.2

* Saving search, prefix, post type and indexing settings on the settings page no longer fails with "Abilities that perform destructive actions require DELETE method."

### 0.5.1

* Debug messages now follow `WP_DEBUG_LOG`. They were written to `wp-content/debug.log` even when it was off.

### 0.5.0

* Image alt text in the post body is now searchable.
* The PHP files that build the settings page now exit when accessed directly.

### 0.4.0

* The default maximum distance behind the best match is now 0.10 (was 0.25), so fewer unrelated posts trail the results. Saved values are unchanged; hybrid search still adds the posts that contain the search term.

### 0.3.0

* Initial release.
