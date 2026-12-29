


(function findPotentialDuplicatesFast() {
    var tableName = 'cmdb_ci_business_app'; // Replace table name here
    var fieldName = 'name'; // Replace field name
    var displayField = 'name';
    var similarityThreshold = 0.80; // 80% similarity
    var maxRecordsToScan = 2000;

   gs.info('=== Starting Duplicate Scan on table: ' + tableName + ' ===');

    var gr = new GlideRecord(tableName);
    gr.addNotNullQuery(fieldName);
    gr.addActiveQuery(); // Scans active records only 
    gr.setLimit(maxRecordsToScan);
    gr.query();

    var records = [];
    while (gr.next()) {
        var rawVal = gr.getValue(fieldName) || '';
        var recordName = gr.getDisplayValue(displayField) || gr.getDisplayValue() || gr.getUniqueValue();
        var recordNumber = gr.getDisplayValue('number') || gr.getUniqueValue();

        // Split into clean words
        var words = rawVal.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/);
        var cleanWords = [];
        var wordMap = {};

        for (var k = 0; k < words.length; k++) {
            var w = words[k];
            if (w.length > 0) {
                cleanWords.push(w);
                wordMap[w] = true; 
            }
        }

        if (cleanWords.length > 0) {
            records.push({
                sys_id: gr.getUniqueValue(),
                number: recordNumber,
                name: recordName,
                raw: rawVal,
                words: cleanWords,
                wordMap: wordMap
            });
        }
    }

    gs.info('Loaded ' + records.length + ' records. Running Fast Word-Overlap Matching...');

    var matchedPairs = 0;
    var startTime = new Date().getTime();

    for (var i = 0; i < records.length; i++) {
        var itemA = records[i];

        for (var j = i + 1; j < records.length; j++) {
            var itemB = records[j];

            var score = getJaccardSimilarity(itemA, itemB);

            if (score >= similarityThreshold) {
                matchedPairs++;
                gs.info(
                    '--------------------------------------------------\n' +
                    '[MATCH ' + (score * 100).toFixed(1) + '%]\n' +
                    '  Record A: ' + itemA.number + ' | Name: "' + itemA.name + '"\n' +
                    '  Record B: ' + itemB.number + ' | Name: "' + itemB.name + '"'
                );
            }
        }
    }

    var totalTime = ((new Date().getTime() - startTime) / 1000).toFixed(2);
    gs.info('=== Scan Complete in ' + totalTime + ' seconds. Found ' + matchedPairs + ' potential duplicate pairs. ===');

    /**
     * Fast Word-Overlap Jaccard Similarity (ES5 Compatible)
     */
    function getJaccardSimilarity(a, b) {
        var intersection = 0;
        var mapB = b.wordMap;

        for (var i = 0; i < a.words.length; i++) {
            if (mapB[a.words[i]]) {
                intersection++;
            }
        }

        var union = a.words.length + b.words.length - intersection;
        if (union === 0) return 0;

        return intersection / union;
    }
})();