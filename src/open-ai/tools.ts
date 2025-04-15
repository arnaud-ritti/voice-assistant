export default {
    get_additional_context: {
        "description": "Elaborate on the user's original query, providing additional context, specificity, and clarity to create a more detailed, expert-level question. The function should transform a simple query into a richer and more informative version that is suitable for an expert to answer.",
        "parameters": {
            "type": "object",
            "properties": {
                "query": {
                  "type": "string",
                  "description": "The elaborated user query. This should fully describe the user's original question, adding depth, context, and clarity. Tailor the expanded query as if the user were asking an expert in the relevant field, providing necessary background or related subtopics that may help inform the response. Start with 'Please use your knowledge base'"
                },
                "options": {
                    "type": "object",
                    "properties": {
                        "num_results": {
                            "type": "number",
                            "description": "Number of top results to return."
                        },
                        "domain_filter": {
                            "type": [
                                "string",
                                "null"
                            ],
                            "description": "Optional domain to narrow the search (e.g. 'finance', 'medical'). Pass null if not needed."
                        },
                        "sort_by": {
                            "type": [
                                "string",
                                "null"
                            ],
                            "enum": [
                                "relevance",
                                "date",
                                "popularity",
                                "alphabetical"
                            ],
                            "description": "How to sort results. Pass null if not needed."
                        }
                    },
                    "required": [
                        "num_results",
                        "domain_filter",
                        "sort_by"
                    ],
                    "additionalProperties": false
                }
            },
            "required": ["query","options"]
        },
        async handler({ query, options }) {
            const retrievedDocs = await this.rag.getRetriever({
                k: 10,
                searchType: "similarity"
            }).invoke(query);
            const docsContent = retrievedDocs.map((doc) => doc.pageContent).join("\n");
            return docsContent;
        }
    },
    increase_font_size: {
        "description": "Increase the font size of the text from the base of 14px. The function should adjust the font size of the text to make it more readable and easier to understand.",
        "parameters": {
            "type": "object",
            "properties": {
                "amount": {
                  "type": "string",
                  "description": "The amount of the font size in pixel. This should be a string with pixel unit."
                }
            },
            "required": ["amount"]
        },
        async handler({ amount }) {
            const output = {
                "callable": `(function() {document.documentElement.style.setProperty('font-size', "${amount}", 'important')})()`,
                "callable_type": "function",
            };
            return output;
        }
    },
    use_accessible_font: {
        "description": "Change the font family to a more accessible and readable font. This function switches the text to a dyslexia-friendly or high-readability font to improve accessibility.",
        "parameters": {
            "type": "object",
            "properties": {
                "fontType": {
                    "type": "string",
                    "enum": ["dyslexic", "readable", "default"],
                    "description": "The type of accessible font to use. 'dyslexic' for OpenDyslexic font, 'readable' for a high-readability sans-serif font or default to rollback."
                }
            },
            "required": ["fontType"]
        },
        async handler({ fontType }) {
            const fonts = {
                dyslexic: "'Open-Dyslexic', sans-serif",
                readable: "'Verdana', sans-serif",
                default: null
            };
            const output = {
                "callable": `(function() {
                    const link = document.createElement('link')
                    link.href = "https://fonts.cdnfonts.com/css/open-dyslexic"
                    link.rel = "stylesheet"
                    document.body.appendChild(link);
                    ${
                        fontType !== "default" ? 
                        `document.body.style.setProperty('font-family', "${fonts[fontType]}", 'important');`
                        : `document.body.style.removeProperty('font-family')`
                    }
                    
                })(document)`,
                "callable_type": "function",
            };
            return output;
        }
    }
}