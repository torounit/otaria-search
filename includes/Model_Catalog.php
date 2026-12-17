<?php
/**
 * Embedding model catalog — enumerates available embedding models.
 *
 * @package Otaria_Search
 */

declare(strict_types=1);

namespace Otaria_Search;

use WordPress\AiClient\AiClient;
use WordPress\AiClient\Providers\Models\DTO\ModelRequirements;
use WordPress\AiClient\Providers\Models\Enums\CapabilityEnum;
use WordPress\AiClient\Providers\ProviderRegistry;

/**
 * Enumerates embedding models available for selection in the admin UI.
 *
 * Lists the models that registered, configured providers report as
 * embedding-capable. Dimensions are not listed: they are detected by probing
 * the model when it is selected (see Abilities::execute_select_model()).
 */
class Model_Catalog {

	/**
	 * Constructor.
	 *
	 * @param ProviderRegistry $registry Provider registry.
	 */
	public function __construct(
		private ProviderRegistry $registry,
	) {}

	/**
	 * Factory: create using the default AI Client registry.
	 *
	 * @return self
	 */
	public static function create(): self {
		return new self( AiClient::defaultRegistry() );
	}

	/**
	 * Return all available embedding models.
	 *
	 * Each element is an array with keys:
	 *  - provider       (string): Provider id, e.g. "openai".
	 *  - provider_label (string): Provider name, e.g. "OpenAI".
	 *  - model          (string): Model id, e.g. "text-embedding-3-small".
	 *  - label          (string): Model name, or its id when it has none.
	 *
	 * @return array<int, array{provider: string, provider_label: string, model: string, label: string}>
	 */
	public function get_available_models(): array {
		$requirements = new ModelRequirements(
			array( CapabilityEnum::embeddingGeneration() ),
			array()
		);

		$models = array();
		foreach ( $this->registry->findModelsMetadataForSupport( $requirements ) as $pmc ) {
			$provider = $pmc->getProvider();
			foreach ( $pmc->getModels() as $model_metadata ) {
				$models[] = array(
					'provider'       => $provider->getId(),
					'provider_label' => $provider->getName(),
					'model'          => $model_metadata->getId(),
					'label'          => '' !== $model_metadata->getName() ? $model_metadata->getName() : $model_metadata->getId(),
				);
			}
		}

		return $models;
	}
}
