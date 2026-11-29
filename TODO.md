# TODOs

## Product image search

- [ ] **Test direct image embeddings with direct Cohere API access.** `cohere/embed-v5.0-fast` advertises text + image support, but the AI gateway's `/v1/embeddings` endpoint rejects image inputs (400). If direct Cohere API access becomes available, test embedding the uploaded image directly and searching against the existing product embeddings. If it works, the vision model call can be removed entirely, cutting a full round-trip from the search pipeline.
