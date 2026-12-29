(function findPotentialDuplicatesFast() {
    var tableName = ''; // Add table name 
    var fieldName = ''; // Add field name
    var displayField = 'name'; // Add display name 
    var similarityThreshold = 0.80; // 80% similarity
    var maxRecordsToScan = 2000;
    var onlyActive = true; // Ignored automatically if table has no 'active' field
    var maxMatchesToLog = 200; // Prevents syslog flooding on noisy thresholds

   var totalStartTime = new Date().getTime(); 
   gs.info('=== Starting Duplicate Scan on table: ' + tableName + ' ===');

    var gr = new GlideRecord(tableName);
    if (!gr.isValid()) {
        gs.error('Duplicate scan aborted: table "' + tableName + '" does not exist or is invalid.');
        return;
    }
    if (!gr.isValidField(fieldName)) {
        gs.error('Duplicate scan aborted: field "' + fieldName + '" does not exist on table "' + tableName + '".');
        return;
    }
    var hasActiveField = gr.isValidField('active');
    var hasNumberField = gr.isValidField('number');
    var hasDisplayField = gr.isValidField(displayField);

    gr.addNotNullQuery(fieldName);
    if (onlyActive && hasActiveField) {
        gr.addActiveQuery();
    } else if (onlyActive && !hasActiveField) {
        gs.info('Note: table "' + tableName + '" has no "active" field; scanning all non-null records up to limit.');
    }
    gr.orderBy(fieldName);
    gr.orderBy('sys_id');
    gr.setLimit(maxRecordsToScan);
    gr.query();

    var hasOwn = Object.prototype.hasOwnProperty;
    var records = [];
    var rowsRead = 0;
    while (gr.next()) {
        rowsRead++
        var sysId = gr.getUniqueValue();
        var rawVal = String(gr.getValue(fieldName) || '');
        var recordName = hasDisplayField ? (gr.getDisplayValue(displayField) || gr.getDisplayValue() || sysId)
            : (gr.getDisplayValue() || sysId);
        var recordNumber = hasNumberField ? (gr.getDisplayValue('number') || '') : '';

        // Strip apostrophes, split punctuation to spaces (keeps accented & non-Latin text)
        var cleaned = rawVal
            .toLowerCase()
            .replace(/['’]/g, '')
            .replace(/[!"#$%&()*+,\-.\/:;<=>?@[\\\]^_`{|}~–—…“”]/g, ' ')
            .replace(/^\s+|\s+$/g, '');
        var words = cleaned ? cleaned.split(/\s+/) : [];
        var cleanWords = [];
        var wordMap = {};

        for (var k = 0; k < words.length; k++) {
            var w = words[k];
            if (w.length > 0 && !hasOwn.call(wordMap, w)) {
                cleanWords.push(w);
                wordMap[w] = true; 
            }
        }

        if (cleanWords.length > 0) {
            records.push({
                sys_id: sysId,
                number: recordNumber,
                name: recordName,
                words: cleanWords,
                wordMap: wordMap
            });
        }
    }

    if (rowsRead >= maxRecordsToScan) {
        gs.info('Warning: hit maxRecordsToScan limit (' + maxRecordsToScan + '). Additional records were not scanned.');
    }

    var compareStartTime = new Date().getTime();
    var loadTime = ((compareStartTime - totalStartTime) / 1000).toFixed(2);
    gs.info('Loaded ' + records.length + ' tokenized records (' + rowsRead + ' rows read) in ' + loadTime + 's. Running Word-Overlap Matching...');

    var matchedPairs = 0;
    var matchesLogged = 0;
    var matchesTruncated = 0;

    for (var i = 0; i < records.length; i++) {
        var itemA = records[i];

        for (var j = i + 1; j < records.length; j++) {
            var itemB = records[j];
            var score = getJaccardSimilarity(itemA, itemB);

            if (score >= similarityThreshold) {
                matchedPairs++;
                if (matchesLogged < maxMatchesToLog) {
                    matchesLogged++;
                    gs.info(
                        '--------------------------------------------------\n' +
                        '[MATCH ' + (score * 100).toFixed(1) + '%]\n' +
                        '  Record A: ' + formatRecord(itemA) + '\n' +
                        '  Record B: ' + formatRecord(itemB)
                    );
                } else {
                    matchesTruncated++;
                }
            }
        }
    }

    var endTime = new Date().getTime();
    var compareTime = ((endTime - compareStartTime) / 1000).toFixed(2);
    var totalTime = ((endTime - totalStartTime) / 1000).toFixed(2);

    var summary = '=== Scan Complete in ' + totalTime + 's (load: ' + loadTime + 's, compare: ' + compareTime + 's). ' +
        'Found ' + matchedPairs + ' potential duplicate pairs.';
    if (matchesTruncated > 0) {
        summary += ' (' + matchesTruncated + ' matches omitted from logs due to maxMatchesToLog=' + maxMatchesToLog + '.)';
    }
    gs.info(summary + ' ===');

    /**
     * Format a record entry for log output.
     */
    function formatRecord(item) {
        var idPart = item.number ? (item.number + ' (' + item.sys_id + ')') : item.sys_id;
        return idPart + ' | Name: "' + item.name + '"';
    }
    /**
     * Fast Word-Overlap Jaccard Similarity (ES5 Compatible)
     */
    function getJaccardSimilarity(a, b) {
        var smaller = a.words.length <= b.words.length ? a : b;
        var larger = a.words.length <= b.words.length ? b : a;
        var intersection = 0;
        var mapB = b.wordMap;

        for (var idx = 0; idx < smaller.words.length; idx++) {
            if (hasOwn.call(larger.wordMap, smaller.words[idx])) {
                intersection++;
            }
        }

        var union = smaller.words.length + larger.words.length - intersection;
        if (union === 0) return 0;

        return intersection / union;
    }
})();